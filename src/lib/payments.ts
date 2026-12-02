import { randomUUID, randomBytes } from "node:crypto";
import { and, desc, eq, gt, inArray, sql } from "drizzle-orm";
import { db, schema } from "./db";
import type { Payment } from "./db/schema";
import { PLANS, applyPlan, tierForPlan, type PlanId } from "./plans";
import { REFERRAL_DAYS, rewardReferrer, takeBackReferral } from "./referral";
import { notifyReferrer } from "./referralNotify";
import { cancelIntent, createCheckout, createIntent, retrieveIntent, wireConfig, type WireConfig } from "./wire";

/** How long one payment can be paid (Wire cancels the intent at the same moment). */
export const PAY_TTL_MS = 30 * 60e3;
/** The payment page asks every 5 seconds; Wire is asked at most this often per payment unless forced (the webhook). */
const MIN_CHECK_MS = 3000;
/** A pending payment for the same plan is reused while this much of its time is left. */
const REUSE_LEFT_MS = 5 * 60e3;
/** The hourly sweep asks Wire again about open and lapsed payments this young. */
const SWEEP_MS = 48 * 3600e3;

export type { Payment };

const orderNo = (now: Date) => `XAU-${now.getTime().toString(36).toUpperCase()}-${randomBytes(3).toString("hex").toUpperCase()}`;

/** Opens a Wire payment and its hosted checkout for a plan (or hands back the one still open for that plan). */
export async function startPayment(userId: string, plan: PlanId, now: Date, cfg: WireConfig, siteUrl: string): Promise<Payment> {
  const [open] = await db.select().from(schema.payments)
    .where(and(eq(schema.payments.userId, userId), eq(schema.payments.plan, plan), eq(schema.payments.status, "PENDING"), gt(schema.payments.expiresAt, new Date(now.getTime() + REUSE_LEFT_MS))))
    .orderBy(desc(schema.payments.createdAt)).limit(1);
  if (open?.checkoutUrl) return open;

  const p = PLANS[plan];
  const id = randomUUID();
  const order = orderNo(now);
  const expiresAt = new Date(now.getTime() + PAY_TTL_MS);
  const site = siteUrl.replace(/\/+$/, "");
  const intent = await createIntent(cfg, {
    amount: p.amount,
    description: `XAU Analytics · ${p.name} · ${order}`,
    expiresAt,
    metadata: { payment: id, order, user: userId, plan },
    idempotencyKey: `xau-${id}-intent`,
  });
  const cancel = () => cancelIntent(cfg, intent.id, `xau-${id}-cancel`).catch(() => {}); // nobody can pay what we could not record
  try {
    const checkout = await createCheckout(cfg, { paymentIntent: intent.id, successUrl: `${site}/pay/${id}`, cancelUrl: `${site}/plans`, idempotencyKey: `xau-${id}-checkout` });
    const [row] = await db.insert(schema.payments).values({
      id, userId, plan, amount: p.amount, days: p.days, status: "PENDING", senderInvoiceNo: order,
      providerRef: intent.id, checkoutUrl: checkout.url, createdAt: now, expiresAt,
    }).returning();
    return row;
  } catch (e) {
    await cancel();
    throw e;
  }
}

/**
 * Marks a paid payment PAID and extends the payer's access, exactly once however many checks race here.
 * Only an open (PENDING) or lapsed (EXPIRED) payment can become PAID: PAID and REFUNDED are final, so a refunded
 * intent that Wire still reports as succeeded never hands its days back.
 */
async function activate(id: string, now: Date): Promise<void> {
  let rewarded: string | null = null;
  await db.transaction(async (tx) => {
    const [won] = await tx.update(schema.payments).set({ status: "PAID", paidAt: now })
      .where(and(eq(schema.payments.id, id), inArray(schema.payments.status, ["PENDING", "EXPIRED"]))).returning();
    if (!won) return; // another check got here first, or the payment is already final
    if (!won.userId) {
      // the payer deleted their account while the payment was open and paid anyway: money in, nobody to give access to
      await tx.update(schema.payments).set({ adminNote: "paid after the account was deleted: refund by hand" }).where(eq(schema.payments.id, id));
      console.warn(`[wire] payment ${id} was paid after its account was deleted; the admin must refund it`);
      return;
    }
    const [u] = await tx.execute<{ access_until: Date | string | null; tier: string | null }>(sql`SELECT access_until, tier FROM users WHERE id = ${won.userId} FOR UPDATE`).then((r) => r.rows);
    const current = u?.access_until ? new Date(u.access_until) : null;
    const next = applyPlan({ tier: u?.tier ?? null, until: current }, now, tierForPlan(won.plan), won.days);
    await tx.update(schema.users).set({ accessUntil: next.until, tier: next.tier }).where(eq(schema.users.id, won.userId));
    await tx.update(schema.payments).set({ accessUntil: next.until, prevTier: u?.tier ?? null, prevUntil: current }).where(eq(schema.payments.id, id));
    rewarded = await rewardReferrer(tx, won.userId, now);
  });
  if (rewarded) await notifyReferrer(rewarded).catch((e) => console.warn("[referral] could not tell the inviter", e));
}

/**
 * Asks Wire about a payment's intent and acts on the answer: succeeded for the full amount in tögrög → access opens;
 * canceled, or unpaid past its time → EXPIRED. An EXPIRED payment is still checked, so money that arrives late is honoured.
 * PAID and REFUNDED are final and are never asked about again.
 * `force` skips the few-seconds throttle (the webhook).
 */
export async function refreshPayment(id: string, now: Date, cfg: WireConfig, o: { force?: boolean } = {}): Promise<Payment | null> {
  const [p] = await db.select().from(schema.payments).where(eq(schema.payments.id, id));
  if (!p) return null;
  if (p.status === "PAID" || p.status === "REFUNDED" || !p.providerRef) return p;
  if (!o.force && p.checkedAt && now.getTime() - p.checkedAt.getTime() < MIN_CHECK_MS) return p;

  const r = await retrieveIntent(cfg, p.providerRef);
  await db.update(schema.payments).set({ checkedAt: now }).where(eq(schema.payments.id, id));
  if (r.status === "succeeded" && r.currency === "MNT" && r.amount >= p.amount) {
    await activate(id, now);
  } else if (p.status === "PENDING" && (r.status === "canceled" || now.getTime() >= p.expiresAt.getTime())) {
    await db.update(schema.payments).set({ status: "EXPIRED" }).where(and(eq(schema.payments.id, id), eq(schema.payments.status, "PENDING")));
  }
  const [fresh] = await db.select().from(schema.payments).where(eq(schema.payments.id, id));
  return fresh ?? null;
}

/**
 * Hourly safety net (scheduler): asks Wire again about every PENDING or EXPIRED payment of the last 48 hours, so money
 * that no payment page or webhook reported still opens access (once: activate() decides). Returns how many became PAID.
 */
export async function sweepPayments(now: Date, cfg: WireConfig | null = wireConfig(process.env)): Promise<number> {
  if (!cfg) return 0;
  const open = await db.select({ id: schema.payments.id }).from(schema.payments)
    .where(and(inArray(schema.payments.status, ["PENDING", "EXPIRED"]), gt(schema.payments.createdAt, new Date(now.getTime() - SWEEP_MS))));
  let paid = 0;
  for (const { id } of open) {
    try {
      if ((await refreshPayment(id, now, cfg))?.status === "PAID") paid++;
    } catch (e) {
      console.warn(`[wire] sweep could not check payment ${id}`, e); // the next hour asks again
    }
  }
  return paid;
}

/** The webhook's way in: the payment whose Wire intent this is, checked now. Null when the intent is not ours. */
export async function refreshByRef(ref: string, now: Date, cfg: WireConfig): Promise<Payment | null> {
  const [p] = await db.select({ id: schema.payments.id }).from(schema.payments).where(eq(schema.payments.providerRef, ref));
  return p ? refreshPayment(p.id, now, cfg, { force: true }) : null;
}

/** The payment, only if it belongs to this user. */
export async function paymentFor(id: string, userId: string): Promise<Payment | null> {
  const [p] = await db.select().from(schema.payments).where(and(eq(schema.payments.id, id), eq(schema.payments.userId, userId)));
  return p ?? null;
}

/** Every payment, newest first, with the payer's email (null once the account was deleted): admins only. */
export async function listPayments(limit = 200) {
  await (await import("./auth")).requireAdmin(); // loaded on call: this module is also used where next-auth is not
  return db.select({
    id: schema.payments.id, email: schema.users.email, plan: schema.payments.plan, amount: schema.payments.amount,
    status: schema.payments.status, createdAt: schema.payments.createdAt, paidAt: schema.payments.paidAt,
    accessUntil: schema.payments.accessUntil, senderInvoiceNo: schema.payments.senderInvoiceNo,
    refundedAt: schema.payments.refundedAt, adminNote: schema.payments.adminNote,
  }).from(schema.payments).leftJoin(schema.users, eq(schema.users.id, schema.payments.userId))
    .orderBy(desc(schema.payments.createdAt)).limit(limit);
}

/** Wire webhook event types that mean money actually went back to the payer (not refund.failed, dispute.won, refund.created...). */
const MONEY_OUT = new Set(["refund.succeeded", "charge.refunded", "payment_intent.refunded", "dispute.lost", "chargeback.created"]);
export const isRefundEvent = (type: string) => MONEY_OUT.has(type);

/**
 * Wire reported a refund or chargeback for this intent (signed webhook). A PAID payment becomes REFUNDED, the
 * access it bought is taken back: when nothing was bought since, the tier and access end from before the payment
 * come back; otherwise the end moves back by the plan's days (never before what is already past) and an admin note records exactly what changed. If this payment earned an inviter their
 * referral days, those are taken back too. A partial refund changes no access and keeps the payment PAID (a later
 * full refund still revokes): it is only noted for the admin. Repeated events change nothing. Returns the payment, or null if not ours.
 */
export async function markRefunded(ref: string, now: Date, ev: { type: string; amount?: number }): Promise<Payment | null> {
  const [p] = await db.select().from(schema.payments).where(eq(schema.payments.providerRef, ref));
  if (!p) return null;
  if (p.status === "REFUNDED") return p;
  if (p.status !== "PAID") {
    await db.update(schema.payments).set({ adminNote: `${ev.type} received for a payment that was ${p.status}; check in Wire` }).where(eq(schema.payments.id, p.id));
    console.warn(`[wire] ${ev.type} for payment ${p.id} in status ${p.status}; flagged for the admin`);
    return (await db.select().from(schema.payments).where(eq(schema.payments.id, p.id)))[0] ?? null;
  }
  if (typeof ev.amount === "number" && ev.amount > 0 && ev.amount < p.amount) {
    const note = `${ev.type} at ${now.toISOString()}: partial (${ev.amount} of ${p.amount}), access NOT changed; decide by hand`;
    await db.update(schema.payments).set({ adminNote: p.adminNote ? `${p.adminNote}; ${note}` : note }).where(eq(schema.payments.id, p.id));
    console.warn(`[wire] payment ${p.id}: ${note}`);
    return (await db.select().from(schema.payments).where(eq(schema.payments.id, p.id)))[0] ?? null;
  }
  await db.transaction(async (tx) => {
    const [won] = await tx.update(schema.payments).set({ status: "REFUNDED", refundedAt: now })
      .where(and(eq(schema.payments.id, p.id), eq(schema.payments.status, "PAID"))).returning();
    if (!won) return; // another delivery got here first
    let note = `${ev.type} at ${now.toISOString()}`;
    if (!won.userId) note += ": account already deleted, no access to take back";
    else {
      const [u] = await tx.execute<{ access_until: Date | string | null; role: string }>(sql`SELECT access_until, role FROM users WHERE id = ${won.userId} FOR UPDATE`).then((r) => r.rows);
      const before = u?.access_until ? new Date(u.access_until) : null;
      if (!before || u.role === "ADMIN") note += ": user had no access end to move";
      else if (won.accessUntil && before.getTime() === won.accessUntil.getTime()) {
        // nothing was bought or given since: put back exactly what this payment replaced (tier and end, never past now)
        const after = won.prevUntil && won.prevUntil.getTime() > now.getTime() ? won.prevUntil : new Date(Math.min(before.getTime(), now.getTime()));
        await tx.update(schema.users).set({ accessUntil: after, tier: won.prevTier as "SIGNAL" | "ROBOT" | "PRO" | null }).where(eq(schema.users.id, won.userId));
        note += `: tier and access end from before the payment put back (${won.prevTier ?? "none"}), ${before.toISOString()} -> ${after.toISOString()}`;
      } else {
        const after = new Date(Math.max(before.getTime() - won.days * 864e5, Math.min(before.getTime(), now.getTime())));
        await tx.update(schema.users).set({ accessUntil: after }).where(eq(schema.users.id, won.userId));
        note += `: access end moved back ${won.days} days, ${before.toISOString()} -> ${after.toISOString()}`;
      }
      if (won.paidAt && (await takeBackReferral(tx, won.userId, won.paidAt, now))) note += `; the inviter's ${REFERRAL_DAYS} referral days taken back`;
    }
    await tx.update(schema.payments).set({ adminNote: won.adminNote ? `${won.adminNote}; ${note}` : note }).where(eq(schema.payments.id, p.id)); // keeps earlier partial-refund notes
    console.warn(`[wire] payment ${p.id} refunded: ${note}`);
  });
  return (await db.select().from(schema.payments).where(eq(schema.payments.id, p.id)))[0] ?? null;
}

/** This user's own payments, newest first, for the plans page. */
export async function paymentsOf(userId: string, limit = 10): Promise<Payment[]> {
  return db.select().from(schema.payments).where(eq(schema.payments.userId, userId)).orderBy(desc(schema.payments.createdAt)).limit(limit);
}
