import { and, eq, inArray } from "drizzle-orm";
import { db, schema } from "../db";
import type { DemoContestEntry } from "../db/schema";
import { NICK_MAX, contestScore, monthOf, monthRange, rankEntries, type BoardRow, type ContestEvent } from "./contest";

const e = schema.demoContestEntries;

/** The member's entry in the contest month `now` falls in, if any. */
export async function myEntry(userId: string, now: Date): Promise<DemoContestEntry | null> {
  const [row] = await db.select().from(e).where(and(eq(e.userId, userId), eq(e.month, monthOf(now))));
  return row ?? null;
}

/**
 * Enters one of the member's own demo accounts in this month's contest under a nickname. Once a month: an entry
 * stays even when its account is reset or deleted, so a bad start cannot be wiped and tried again.
 */
export async function joinContest(userId: string, accountId: string, nick: string, now: Date): Promise<{ entry?: DemoContestEntry; error?: "account" | "nick" | "joined" }> {
  const name = nick.trim().replace(/\s+/g, " ");
  if (!name || name.length > NICK_MAX) return { error: "nick" };
  const [acct] = await db.select({ id: schema.demoAccounts.id }).from(schema.demoAccounts)
    .where(and(eq(schema.demoAccounts.id, accountId), eq(schema.demoAccounts.userId, userId)));
  if (!acct) return { error: "account" };
  const [entry] = await db.insert(e).values({ userId, accountId, month: monthOf(now), nick: name, joinedAt: now }).onConflictDoNothing().returning();
  return entry ? { entry } : { error: "joined" };
}

/** The month's board, scored up to `now`. */
export async function contestBoard(month: string, now: Date): Promise<BoardRow[]> {
  const entries = await db.select().from(e).where(eq(e.month, month));
  if (!entries.length) return [];
  const ids = entries.flatMap((x) => (x.accountId ? [x.accountId] : []));
  const [cash, orders] = ids.length ? await Promise.all([
    db.select({ accountId: schema.demoCash.accountId, kind: schema.demoCash.kind, balanceAfter: schema.demoCash.balanceAfter, at: schema.demoCash.at })
      .from(schema.demoCash).where(inArray(schema.demoCash.accountId, ids)),
    db.select({ accountId: schema.demoOrders.accountId, profit: schema.demoOrders.profit, closedAt: schema.demoOrders.closedAt, source: schema.demoOrders.source })
      .from(schema.demoOrders).where(and(inArray(schema.demoOrders.accountId, ids), eq(schema.demoOrders.status, "CLOSED"))),
  ]) : [[], []];
  const { from, to } = monthRange(month);
  const until = Math.min(to, now.getTime() + 1);
  return rankEntries(entries.map((x) => {
    const mine = cash.filter((c) => c.accountId === x.accountId);
    const joined = x.joinedAt.getTime();
    // A reset wipes the account's trades and leaves one RESET row dated when it happened.
    const voided = !x.accountId || mine.some((c) => c.kind === "RESET" && c.at.getTime() > joined);
    const events: ContestEvent[] = [
      ...mine.map((c) => ({ at: c.at.getTime(), kind: "cash" as const, balanceAfter: c.balanceAfter })),
      ...orders.filter((o) => o.accountId === x.accountId && o.closedAt && o.profit !== null)
        .map((o) => ({ at: o.closedAt!.getTime(), kind: "trade" as const, profit: o.profit!, manual: o.source !== "BOT" })),
    ];
    const score = voided ? { returnPct: 0, trades: 0, wins: 0, maxDdPct: 0, out: false } : contestScore(events, Math.max(from, joined), until);
    return { ...score, nick: x.nick, userId: x.userId, voided };
  }));
}
