/**
 * The monthly Demo contest: members enter one demo account for a UTC calendar month and are placed by the return of
 * the trades they take by hand. Pure: the reading and writing is in contestDb.ts.
 *
 * The rules are a prop firm challenge's in small, so the board rewards trading the way the course teaches it:
 *  - each trade's return is its profit over the balance it was taken with, compounded, so a deposit buys nothing;
 *  - only hand trades closed after joining and inside the month count (the demo bot's do not);
 *  - an entry is placed once it has CONTEST_MIN_TRADES trades;
 *  - an entry whose drawdown from its best point passes CONTEST_MAX_DD percent is out for the month.
 */
export const CONTEST_MIN_TRADES = 5;
export const CONTEST_MAX_DD = 10;
export const NICK_MAX = 20;

/** What happened on an account, in time: money put in or taken out (the balance after it), or a closed trade. */
export type ContestEvent =
  | { at: number; kind: "cash"; balanceAfter: number }
  | { at: number; kind: "trade"; profit: number; manual: boolean };
export type ContestScore = { returnPct: number; trades: number; wins: number; maxDdPct: number; out: boolean };

/** The contest month a moment falls in, as "2026-12" (UTC). */
export const monthOf = (d: Date) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
/** A contest month's first moment and the first moment after it. */
export function monthRange(month: string): { from: number; to: number } {
  const [y, m] = month.split("-").map(Number);
  return { from: Date.UTC(y, m - 1, 1), to: Date.UTC(y, m, 1) };
}

/** An account's score from `from` (inclusive) to `to` (exclusive). */
export function contestScore(events: readonly ContestEvent[], from: number, to: number): ContestScore {
  let balance = 0, curve = 1, peak = 1, maxDd = 0, trades = 0, wins = 0;
  for (const e of [...events].sort((a, b) => a.at - b.at)) {
    if (e.kind === "cash") { balance = e.balanceAfter; continue; }
    const before = balance;
    balance += e.profit;
    if (!e.manual || e.at < from || e.at >= to || before <= 0) continue;
    trades++;
    if (e.profit > 0) wins++;
    curve *= Math.max(0, 1 + e.profit / before);
    peak = Math.max(peak, curve);
    maxDd = Math.max(maxDd, ((peak - curve) / peak) * 100);
  }
  return { returnPct: (curve - 1) * 100, trades, wins, maxDdPct: maxDd, out: maxDd > CONTEST_MAX_DD };
}

export type BoardInput = ContestScore & { nick: string; userId: string; /** the entered account was reset or deleted */ voided: boolean };
export type BoardRow = BoardInput & { place: number | null; status: "ranked" | "few" | "out" | "void" };

/** The board: those placed, best return first, then those not yet placed, those out, and voided entries. */
export function rankEntries(rows: readonly BoardInput[]): BoardRow[] {
  const status = (r: BoardInput): BoardRow["status"] => (r.voided ? "void" : r.out ? "out" : r.trades < CONTEST_MIN_TRADES ? "few" : "ranked");
  const order = { ranked: 0, few: 1, out: 2, void: 3 } as const;
  const sorted = rows.map((r) => ({ ...r, status: status(r) }))
    .sort((a, b) => order[a.status] - order[b.status] || b.returnPct - a.returnPct || b.trades - a.trades || a.nick.localeCompare(b.nick));
  let place = 0;
  return sorted.map((r) => ({ ...r, place: r.status === "ranked" ? ++place : null }));
}
