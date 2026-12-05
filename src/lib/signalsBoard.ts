import "./i18n.server";
import { and, eq, gte } from "drizzle-orm";
import { db, schema } from "./db";
import type { User } from "./db/schema";
import { getSetupsCached, ENTRY_FRESH_MS, type AnySetup } from "./setup/build";
import { SESSION_RULES, hourUtc } from "./setup/sessionRules";
import { EXP_SIZE, expRuleOf } from "./setup/expRules";
import { finalCandles, loadCandles, SYMBOL } from "./ingest/prices";
import { signalOutcome, type Outcome } from "./signalOutcome";
import { asSent, BACKTEST, DAILY_CAP, expectedPerDay, methodOf, methodRows, methodText, statusBadge, tierOf, underCap, wantsMethod, wantsNotice, offOf, type MethodId, type MethodStatus, type Statuses, type Tier } from "./methods";
import { marketClosed } from "./setup/setups";
import type { Viewer } from "./viewer";

/**
 * Everything the Signals page (/setup) shows for one member, built on the server: today's timeline of every sending
 * method, the member's active and closed signals, and each method's live record. Plain data, so the page's client
 * parts (live P&L, the tier filter) can take it as props.
 */
export type TimelineState = "waiting" | "watch" | "fired" | "skipped";
export type TimelineItem = {
  id: string; name: string; tier: Tier; from: string; to: string; start: number; state: TimelineState; note: string;
  side: "BUY" | "SELL" | null; r: number | null; mine: boolean;
};
export type RobotState = "entered" | "waiting" | "missed" | "off";
export type ActiveCard = {
  id: string; setupId: string; name: string; tier: Tier; side: "BUY" | "SELL"; entry: number; stop: number; target: number;
  rr: number; size: number; at: string; validTo: string; robot: RobotState;
};
export type ClosedRow = { id: string; name: string; tier: Tier; side: "BUY" | "SELL"; entry: number; kind: Outcome["kind"]; r: number; at: string };
export type MethodLine = {
  id: string; name: string; tier: Tier; status: MethodStatus; badge: string; trades: number; winPct: number | null; totalR: number; pf: number | null;
  last: number[]; robot: boolean;
  bt: { avgR: number; pf: number; perDay: number }; // backtest, 2023 → (the half the rules were not tuned on)
};
export type Board = {
  today: { count: number; expected: number; cap: number; weekday: boolean };
  timeline: TimelineItem[]; active: ActiveCard[]; closed: ClosedRow[]; methods: MethodLine[]; paperMuted: boolean;
};

const DAY = 864e5, M15 = 15 * 6e4;
const LOOKBACK = 7 * DAY;
const at = (v: Viewer, h: number) => v.ub(hourUtc((h + 8) % 24)); // a UTC hour on the viewer's clock
const r2 = (x: number) => Math.round(x * 100) / 100;

/** A method's entry window in UTC hours: a session rule's breakout hours, a paper method's signal hours. */
function windowOf(id: string): [number, number] | null {
  const core = SESSION_RULES.find((r) => r.id === id);
  if (core) return [core.rangeTo, core.entryTo];
  const e = expRuleOf(id);
  return e ? [e.from, e.to] : null;
}

/** The robot's part in a signal for this member: an entry of the same side seen within the entry window, else why not. */
function robotState(u: Pick<User, "methods">, setupId: string, side: string, createdAt: Date, off: ReadonlySet<string>, running: boolean, entries: { side: string; openedAt: Date }[], now: Date): RobotState {
  const t0 = createdAt.getTime() - 2 * 6e4, t1 = createdAt.getTime() + ENTRY_FRESH_MS;
  if (entries.some((e) => e.side === side && e.openedAt.getTime() >= t0 && e.openedAt.getTime() <= t1)) return "entered";
  if (!running || !wantsMethod(u, setupId, off)) return "off";
  return now.getTime() <= t1 ? "waiting" : "missed";
}

export async function signalsBoard(user: User, st: Statuses, now: Date, v: Viewer): Promise<Board> {
  const { t } = v;
  const off = offOf(st);
  const dayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const [view, rows, rowsLive, bot, entries] = await Promise.all([
    getSetupsCached(now, v),
    db.select().from(schema.signals).where(and(gte(schema.signals.sentTo, 0), gte(schema.signals.createdAt, new Date(now.getTime() - LOOKBACK)))).orderBy(schema.signals.createdAt),
    methodRows(now),
    db.select({ state: schema.botLive.state }).from(schema.botLive).where(eq(schema.botLive.userId, user.id)),
    db.select({ side: schema.botEntries.side, openedAt: schema.botEntries.openedAt }).from(schema.botEntries).where(and(eq(schema.botEntries.userId, user.id), gte(schema.botEntries.openedAt, new Date(now.getTime() - LOOKBACK)))),
  ]);
  const bars = rows.length ? finalCandles(await loadCandles(SYMBOL, "15min", Math.ceil(LOOKBACK / M15) + 16), "15min", now) : [];
  // what reached this member: notified, and under the daily cap that day
  const sent = asSent(st);
  const mine = rows.filter((s) => wantsNotice(user, s.setupId, sent) && underCap(user, s, rows, sent)).map((s) => ({ ...s, outcome: signalOutcome(s, bars, now) }));
  const tier = (setupId: string): Tier => { const m = methodOf(setupId); return m ? tierOf(st[m]) : "proven"; };
  const todays = mine.filter((s) => s.createdAt >= dayStart);
  const running = bot.some((b) => b.state === "RUNNING");

  const setups: AnySetup[] = [...view.setups, ...(view.exp ?? []).filter((s) => !off.has(s.id))];
  const timeline = setups.flatMap((s): TimelineItem[] => {
    const w = windowOf(s.id);
    if (!w) return [];
    const fired = todays.filter((x) => x.setupId === s.id).at(-1);
    const state: TimelineState = fired || s.status === "ACTIVE" ? "fired" : s.status === "FORMING" ? "waiting" : s.status === "WATCH" ? "watch" : "skipped";
    const side = fired ? (fired.side as "BUY" | "SELL") : s.status === "ACTIVE" ? s.side : null;
    return [{
      id: s.id, name: s.name, tier: tier(s.id), from: at(v, w[0]), to: at(v, w[1]), start: w[0], state, side,
      note: state === "fired" ? (fired?.outcome.kind === "OPEN" || !fired ? t("Идэвхтэй", "Active") : t("Хаагдсан", "Closed")) : s.headline,
      r: fired && fired.outcome.kind !== "OPEN" ? fired.outcome.r : null,
      mine: wantsNotice(user, s.id, st),
    }];
  }).sort((a, b) => a.start - b.start || a.name.localeCompare(b.name));

  const sizeOf = (setupId: string) => (methodOf(setupId) === "core" ? (view.setups.find((x) => x.id === setupId && x.status === "ACTIVE")?.size ?? 1) : EXP_SIZE);
  const active = mine.filter((s) => s.outcome.kind === "OPEN").reverse().map((s): ActiveCard => ({
    id: s.id, setupId: s.setupId, name: s.name, tier: tier(s.setupId), side: s.side as "BUY" | "SELL", entry: s.entry, stop: s.stop, target: s.target,
    rr: r2(Math.abs(s.target - s.entry) / Math.abs(s.entry - s.stop)), size: sizeOf(s.setupId), at: s.createdAt.toISOString(),
    validTo: new Date(s.createdAt.getTime() + ENTRY_FRESH_MS).toISOString(),
    robot: robotState(user, s.setupId, s.side, s.createdAt, off, running, entries, now),
  }));
  const closed = mine.filter((s) => s.outcome.kind !== "OPEN" && s.outcome.r !== null).reverse().slice(0, 20).map((s): ClosedRow => ({
    id: s.id, name: s.name, tier: tier(s.setupId), side: s.side as "BUY" | "SELL", entry: s.entry, kind: s.outcome.kind, r: s.outcome.r!, at: (s.outcome.at ?? s.createdAt).toISOString(),
  }));

  const methods = rowsLive.map((m): MethodLine => ({
    id: m.id, name: methodText(m.id, v).name, tier: tierOf(m.status), status: m.status, badge: statusBadge(m.status, v),
    trades: m.live.trades, winPct: m.live.trades ? Math.round((100 * m.live.wins) / m.live.trades) : null, totalR: m.live.totalR, pf: m.live.pf,
    last: m.live.last, bt: { avgR: BACKTEST[m.id].second.avgR, pf: BACKTEST[m.id].second.pf, perDay: BACKTEST[m.id].perDay },
    robot: wantsMethod(user, m.id === "core" ? "asian-breakout" : m.id, off),
  }));

  const weekday = !marketClosed(now) && now.getUTCDay() >= 1 && now.getUTCDay() <= 5;
  const notified = (Object.keys(st) as MethodId[]).filter((m) => wantsNotice(user, m === "core" ? "asian-breakout" : m, st));
  return {
    today: { count: todays.length, expected: weekday ? r2(Math.min(DAILY_CAP, expectedPerDay(st, notified))) : 0, cap: DAILY_CAP, weekday },
    timeline, active, closed, methods, paperMuted: user.paperMuted,
  };
}
