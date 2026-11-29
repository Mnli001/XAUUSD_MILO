import { and, eq, gte, isNotNull } from "drizzle-orm";
import { db, schema } from "../db";
import { hasAccess } from "../access";
import { findUserById } from "../users";
import { getAsianOrders } from "../setup/build";
import { accountState, closePriceFor, pnl, type Price } from "./engine";
import { botEntry, botGuard, type BotOrder } from "./bot";
import { BOT_RISK } from "./botRules";
import { closeOpenPosition } from "./demo";

const a = schema.demoAccounts, o = schema.demoOrders;
const r2 = (n: number) => Math.round(n * 100) / 100;
const dayStartUtc = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));

export async function startDemoBot(userId: string, accountId: string, riskPct: number, p: Price | null, now: Date): Promise<{ ok?: true; error?: "account" | "paid" | "risk" }> {
  const user = await findUserById(userId);
  if (!user || !hasAccess(user, now)) return { error: "paid" };
  if (!(riskPct >= BOT_RISK.min && riskPct <= BOT_RISK.max)) return { error: "risk" };
  const [acct] = await db.select().from(a).where(and(eq(a.id, accountId), eq(a.userId, userId)));
  if (!acct) return { error: "account" };
  const open = await db.select().from(o).where(and(eq(o.accountId, accountId), eq(o.status, "OPEN")));
  const equity = accountState(acct.balance, acct.leverage, open.map((x) => ({ side: x.side === "SELL" ? "SELL" as const : "BUY" as const, lots: x.lots, openPrice: x.openPrice! })), p).equity;
  await db.update(a).set({ botOn: true, botRiskPct: r2(riskPct), botStartedAt: now, botPeak: equity, botGuard: null, botGuardAt: null, botStatus: "WAIT", botStatusAt: now }).where(eq(a.id, accountId));
  return { ok: true };
}

/** Stops new entries; the bot's open trades keep their stop, target and closing time. */
export async function stopDemoBot(userId: string, accountId: string): Promise<boolean> {
  return (await db.update(a).set({ botOn: false, botStatus: "STOPPED", botStatusAt: new Date() }).where(and(eq(a.id, accountId), eq(a.userId, userId))).returning({ id: a.id })).length > 0;
}

async function closeBotTrades(accountId: string, p: Price, now: Date) {
  const open = await db.select({ id: o.id }).from(o).where(and(eq(o.accountId, accountId), eq(o.status, "OPEN"), eq(o.source, "BOT")));
  for (const x of open) await closeOpenPosition(x.id, p, "BOT_LIMIT", now);
}

/**
 * The bot's turn on every account it runs on: its access and loss limits first, then each live Setup signal. What it
 * did or why it held back is kept as a status code for the page (see the Bot card).
 */
export async function runDemoBots(p: Price, now: Date, deps: { orders: (now: Date) => Promise<BotOrder[]> } = { orders: getAsianOrders }): Promise<number> {
  const accounts = await db.select().from(a).where(eq(a.botOn, true));
  if (!accounts.length) return 0;
  let signals: BotOrder[] = [];
  try { signals = await deps.orders(now); } catch (e) { console.error("[demo-bot] signals failed", e); }
  const nowSec = Math.floor(now.getTime() / 1000);
  const today = dayStartUtc(now);
  let entered = 0;
  for (const acct of accounts) {
    const status = (s: string, extra: Partial<typeof a.$inferInsert> = {}) => db.update(a).set({ botStatus: s, botStatusAt: now, ...extra }).where(eq(a.id, acct.id));
    const user = await findUserById(acct.userId);
    if (!user || !hasAccess(user, now)) { await status("NO_ACCESS", { botOn: false, botGuard: "NO_ACCESS", botGuardAt: now }); continue; }

    const open = await db.select().from(o).where(and(eq(o.accountId, acct.id), eq(o.status, "OPEN")));
    const held = open.map((x) => ({ side: x.side === "SELL" ? "SELL" as const : "BUY" as const, lots: x.lots, openPrice: x.openPrice! }));
    const st = accountState(acct.balance, acct.leverage, held, p);
    const peak = Math.max(acct.botPeak ?? st.equity, st.equity);

    // A day's hold ends with the UTC day (08:00 in Ulaanbaatar, as the robot's day).
    let guard = acct.botGuard;
    if (guard === "LOSS_DAY" && acct.botGuardAt && acct.botGuardAt < today) guard = null;
    if (!guard) {
      const closedToday = await db.select({ profit: o.profit, source: o.source }).from(o).where(and(eq(o.accountId, acct.id), eq(o.status, "CLOSED"), gte(o.closedAt, today)));
      const allToday = closedToday.reduce((s, x) => s + (x.profit ?? 0), 0);
      const botClosed = closedToday.filter((x) => x.source === "BOT").reduce((s, x) => s + (x.profit ?? 0), 0);
      const botFloating = open.filter((x) => x.source === "BOT").reduce((s, x) => s + pnl(x.side === "SELL" ? "SELL" : "BUY", x.lots, x.openPrice!, closePriceFor(x.side === "SELL" ? "SELL" : "BUY", p)), 0);
      const hit = botGuard({ equity: st.equity, peak, dayStartBalance: acct.balance - allToday, dayBotLoss: -Math.min(0, botClosed + botFloating) });
      if (hit) {
        await closeBotTrades(acct.id, p, now);
        await status(hit, { botGuard: hit, botGuardAt: now, botPeak: peak, ...(hit === "LOSS_DD" ? { botOn: false } : {}) });
        continue;
      }
    }
    if (guard) { await status(guard, { botGuard: guard, botPeak: peak }); continue; }

    let last = "WAIT";
    const botOpen = open.filter((x) => x.source === "BOT").map((x) => ({ side: x.side === "SELL" ? "SELL" as const : "BUY" as const }));
    const taken = new Set((await db.select({ id: o.botOrderId }).from(o).where(and(eq(o.accountId, acct.id), isNotNull(o.botOrderId)))).map((x) => x.id));
    for (const sig of signals) {
      const r = botEntry(sig, p, { balance: acct.balance, leverage: acct.leverage, riskPct: acct.botRiskPct, botOpen, allOpen: held, taken: taken.has(sig.id) }, nowSec);
      const side = sig.dir > 0 ? "BUY" : "SELL";
      if ("skip" in r) {
        // A signal it already took reads as taken, not as held back.
        last = r.skip === "taken" ? `ENTERED:${side}:${sig.rule}` : `SKIP:${r.skip}:${side}:${sig.rule}${r.detail !== undefined ? `:${r.detail}` : ""}`;
        continue;
      }
      const k = r.ok;
      try {
        await db.insert(o).values({
          accountId: acct.id, userId: acct.userId, side: k.side, type: "MARKET", status: "OPEN", lots: k.lots, openPrice: k.fill, openedAt: now,
          sl: k.sl, tp: k.tp, source: "BOT", botOrderId: sig.id, rule: sig.rule, exitAt: k.exitAt ? new Date(k.exitAt * 1000) : null, createdAt: now,
        });
      } catch { continue; } // taken a moment ago by another run (the unique index on the signal)
      entered++;
      taken.add(sig.id);
      botOpen.push({ side: k.side });
      held.push({ side: k.side, lots: k.lots, openPrice: k.fill });
      last = `ENTERED:${side}:${sig.rule}`;
    }
    if (!signals.length) last = acct.botStatus?.startsWith("ENTERED") && acct.botStatusAt && now.getTime() - acct.botStatusAt.getTime() < 3600e3 ? acct.botStatus : "WAIT";
    await status(last, { botPeak: peak, botGuard: null });
  }
  return entered;
}
