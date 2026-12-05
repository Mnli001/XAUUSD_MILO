import "./i18n.server";
import { and, asc, eq, gte, inArray, isNotNull, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "./db";
import type { User } from "./db/schema";
import { findUserById } from "./users";
import { hourUtc, SESSION_IDS } from "./setup/sessionRules";
import { EXP_IDS, EXP_RULES, EXP_SIZE, expRuleOf, isExpId, type ExpId } from "./setup/expRules";
import { hasAccess } from "./access";
import { finalCandles, loadCandles, SYMBOL } from "./ingest/prices";
import { signalOutcome, type Outcome } from "./signalOutcome";
import { deliver, esc, telegramTiming } from "./telegram";
import { prefsOf } from "./prefsDb";
import { MN_VIEWER, viewer, type Viewer } from "./viewer";

/**
 * Trading methods. "core" is the three session breakouts (setup/sessionRules) with the quality filter (setup/quality.ts,
 * the lab's core-sessions-pml: PASS, final hold-out positive): ✅ proven, the robot trades it by default. Every other method (setup/expRules) is 🧪 paper: its signals go to every member with a
 * signals plan (unless they mute paper, users.paper_muted) clearly marked as a paper test, and the robot trades it only
 * for a member who turned it on (users.methods, default {core}) at EXP_SIZE. The record corrects itself (reviewMethods,
 * hourly): a paper method whose live record is good enough is promoted (✅ proven, offered for the robot), one whose
 * record breaks a stop rule is stopped and the next lab candidate held in reserve takes its place.
 */
export type MethodId = "core" | ExpId;
export const METHOD_IDS: readonly MethodId[] = ["core", ...EXP_IDS];
/** paper: sent, marked 🧪 · promoted: ✅ by its live record · retired: ⏸ stopped · reserve: not sent until it replaces one. */
export type MethodStatus = "core" | "paper" | "promoted" | "retired" | "reserve";
export type Tier = "proven" | "paper";
export const tierOf = (s: MethodStatus): Tier => (s === "core" || s === "promoted" ? "proven" : "paper");
/** Statuses of the methods (core is always core); see methodStatuses. */
export type Statuses = Readonly<Record<MethodId, MethodStatus>>;
const isOff = (s: MethodStatus | undefined) => s === "retired" || s === "reserve";

/** The record since each method went live as it trades now: the core and the New York ORB from their quality filter (2026-12-07), the other experimental ones from launch. */
export const METHOD_SINCE: Record<MethodId, Date> = {
  core: new Date("2026-12-07T00:00:00Z"),
  "exp-ny-orb": new Date("2026-12-07T00:00:00Z"),
  "exp-smc-ob": new Date("2026-12-03T00:00:00Z"),
  "exp-rsi-pullback": new Date("2026-12-03T00:00:00Z"),
  ...(Object.fromEntries(EXP_IDS.slice(3).map((id) => [id, new Date("2026-12-05T00:00:00Z")])) as Record<Exclude<ExpId, "exp-ny-orb" | "exp-smc-ob" | "exp-rsi-pullback">, Date>),
};

/**
 * Broker 2019-01 → 2026-11, spread $0.30, halves split at 2023-01-01 (scripts/exp-methods-check.ts, run 2026-12-03).
 * mcDdR: the 95th-percentile max drawdown (R) of 10,000 Monte Carlo runs of 250 trades resampled from the method's
 * 2023-01 → 2025-06 trades (scripts/lab/reports/<id>.json, run 2026-12-05): a live drawdown past it retires the method.
 * The core and the New York ORB are with the quality filter (core-sessions-pml, exp-ny-orb-pml); their first half
 * (2019–2022) is the filter's training data, so only the second half is out of sample for them.
 */
export type Backtest = { n: number; perDay: number; winPct: number; pf: number; avgR: number; maxDdR: number; first: { avgR: number; pf: number }; second: { avgR: number; pf: number }; mcDdR: number };
export const BACKTEST: Record<MethodId, Backtest> = {
  core: { n: 403, perDay: 0.2, winPct: 52.4, pf: 1.62, avgR: 0.234, maxDdR: 13.2, first: { avgR: 0.246, pf: 1.69 }, second: { avgR: 0.226, pf: 1.57 }, mcDdR: 15.9 },
  // scripts/exp-methods-check.ts and scripts/lab/ledger.json (DD95), run 2026-12-05 with the lab's one-trade-at-a-time rule
  "exp-ny-orb": { n: 804, perDay: 0.39, winPct: 53, pf: 1.24, avgR: 0.076, maxDdR: 18.8, first: { avgR: 0.038, pf: 1.12 }, second: { avgR: 0.107, pf: 1.34 }, mcDdR: 15.9 },
  "exp-smc-ob": { n: 371, perDay: 0.18, winPct: 41.8, pf: 1.12, avgR: 0.056, maxDdR: 18.8, first: { avgR: -0.017, pf: 0.97 }, second: { avgR: 0.127, pf: 1.29 }, mcDdR: 23.2 },
  "exp-rsi-pullback": { n: 1456, perDay: 0.71, winPct: 41.8, pf: 1.02, avgR: 0.012, maxDdR: 36.5, first: { avgR: 0.008, pf: 1.01 }, second: { avgR: 0.015, pf: 1.03 }, mcDdR: 46.1 },
  "late-trend-drift": { n: 131, perDay: 0.06, winPct: 51.1, pf: 1.16, avgR: 0.041, maxDdR: 7.2, first: { avgR: -0.046, pf: 0.83 }, second: { avgR: 0.097, pf: 1.39 }, mcDdR: 10.7 },
  "monday-gap-fill": { n: 179, perDay: 0.09, winPct: 48, pf: 0.79, avgR: -0.11, maxDdR: 23.2, first: { avgR: -0.192, pf: 0.67 }, second: { avgR: -0.056, pf: 0.89 }, mcDdR: 24.2 },
  "shanghai-open-breakout": { n: 773, perDay: 0.38, winPct: 31.2, pf: 1.01, avgR: 0.006, maxDdR: 80.7, first: { avgR: -0.106, pf: 0.86 }, second: { avgR: 0.083, pf: 1.12 }, mcDdR: 56.4 },
  "pdhl-breakout-h4": { n: 1131, perDay: 0.55, winPct: 43.9, pf: 1.07, avgR: 0.032, maxDdR: 39.1, first: { avgR: 0.011, pf: 1.02 }, second: { avgR: 0.049, pf: 1.11 }, mcDdR: 44.5 },
  "pweek-sweep": { n: 504, perDay: 0.24, winPct: 38.3, pf: 0.78, avgR: -0.117, maxDdR: 68.4, first: { avgR: -0.113, pf: 0.79 }, second: { avgR: -0.121, pf: 0.77 }, mcDdR: 50 },
  "ny-1500-fade": { n: 432, perDay: 0.21, winPct: 39.4, pf: 0.88, avgR: -0.076, maxDdR: 38.9, first: { avgR: -0.051, pf: 0.91 }, second: { avgR: -0.097, pf: 0.85 }, mcDdR: 65.3 },
  "inside-day-breakout": { n: 141, perDay: 0.07, winPct: 51.1, pf: 1.07, avgR: 0.029, maxDdR: 18.4, first: { avgR: 0.141, pf: 1.35 }, second: { avgR: -0.058, pf: 0.86 }, mcDdR: 57.9 },
  "asian-fade-london": { n: 149, perDay: 0.07, winPct: 32.9, pf: 0.82, avgR: -0.129, maxDdR: 27.6, first: { avgR: -0.135, pf: 0.81 }, second: { avgR: -0.122, pf: 0.83 }, mcDdR: 71.4 },
  "nr7-breakout": { n: 242, perDay: 0.12, winPct: 44.2, pf: 1.06, avgR: 0.028, maxDdR: 17.6, first: { avgR: 0.143, pf: 1.3 }, second: { avgR: -0.078, pf: 0.83 }, mcDdR: 65.4 },
  "overlap-ema-pullback": { n: 809, perDay: 0.39, winPct: 44, pf: 0.94, avgR: -0.029, maxDdR: 57.1, first: { avgR: 0.031, pf: 1.06 }, second: { avgR: -0.075, pf: 0.87 }, mcDdR: 72.4 },
  "london-orb": { n: 667, perDay: 0.32, winPct: 33.1, pf: 0.97, avgR: -0.02, maxDdR: 57.2, first: { avgR: 0.043, pf: 1.07 }, second: { avgR: -0.067, pf: 0.91 }, mcDdR: 89.6 },
};

/** A method's name, its entry in one plain line, and when it usually signals (on the viewer's clock). */
export function methodText(id: MethodId, v: Viewer = MN_VIEWER): { name: string; entry: string; hours: string } {
  const { t, ub, zone } = v;
  if (id === "core") return {
    name: t("Үндсэн арга: 3 сешний breakout", "Core: the 3 session breakouts"),
    entry: t("Ази, Нью-Йоркийн нээлт, хоёр дахь цагийн хүрээнээс өдөр ба 4 цагийн trend-ийн чиглэлд гарсан эхний 15 минутын хаалтаар орно.", "The first 15-minute close out of the Asian, New York opening or second-hour range in the direction of the daily and 4-hour trends."),
    hours: `${ub("15:00")}–${ub("20:00")}, ${ub("21:30")}–${ub("02:00")} (${zone})`,
  };
  const rule = expRuleOf(id)!;
  const at = (h: number) => ub(hourUtc((h + 8) % 24));
  return { name: rule.name(v), entry: rule.entry(v), hours: `${at(rule.from)}–${at(rule.to)} (${zone})` };
}

/** Which method a signal's setup belongs to; null for an id that is neither (an old rule). */
export const methodOf = (setupId: string): MethodId | null =>
  (SESSION_IDS as readonly string[]).includes(setupId) ? "core" : isExpId(setupId) ? setupId : null;

/** A member's robot methods: the stored ones that exist and are not off (stopped or in reserve), in catalog order; never empty (core). */
export function activeMethods(stored: readonly string[] | null | undefined, off: ReadonlySet<string>): MethodId[] {
  const mine = new Set(stored ?? ["core"]);
  const ok = METHOD_IDS.filter((m) => mine.has(m) && !off.has(m));
  return ok.length ? ok : ["core"];
}

/** Whether the member's ROBOT takes this setup's orders (users.methods). A setup of no known method (an old rule) is not filtered. */
export function wantsMethod(u: Pick<User, "methods"> | { methods?: string[] | null }, setupId: string, off: ReadonlySet<string>): boolean {
  const m = methodOf(setupId);
  return m === null || activeMethods(u.methods, off).includes(m);
}

/**
 * Whether the member is NOTIFIED of this setup's signals (Telegram, push, the site's alerts): the core as their robot
 * methods say; a paper or promoted method unless it is off, to everyone who has not muted paper, and always to a member
 * who turned it on for the robot.
 */
export function wantsNotice(u: { methods?: string[] | null; paperMuted?: boolean | null }, setupId: string, st: Statuses): boolean {
  const m = methodOf(setupId);
  if (m === null) return true;
  if (m === "core") return wantsMethod(u, setupId, offOf(st));
  if (isOff(st[m])) return false;
  return st[m] === "promoted" || !u.paperMuted || (u.methods ?? []).includes(m);
}

/** At most this many signals reach one member in a UTC trading day (every method's hours fall inside one). Core is never held back. */
export const DAILY_CAP = 6;
/**
 * Whether member `u` gets signal `s` under the daily cap, given the signals sent that UTC day before it (`earlier`,
 * any order): a proven one always; a paper one only while fewer than DAILY_CAP of the day's signals reached them.
 * The same answer at send time and at result time, so a member who missed a signal is not sent its result.
 */
export function underCap(u: Parameters<typeof wantsNotice>[0], s: { setupId: string; createdAt: Date }, earlier: readonly { setupId: string; createdAt: Date }[], st: Statuses): boolean {
  const proven = (id: string) => { const m = methodOf(id); return m === null || tierOf(st[m]) === "proven"; };
  if (proven(s.setupId)) return true;
  const day = s.createdAt.toISOString().slice(0, 10);
  let n = 0;
  // the day in order: a proven signal always counts, a paper one only if the cap let it through
  for (const x of [...earlier].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())) {
    if (x.createdAt >= s.createdAt || x.createdAt.toISOString().slice(0, 10) !== day || !wantsNotice(u, x.setupId, st)) continue;
    if (proven(x.setupId) || n < DAILY_CAP) n++;
  }
  return n < DAILY_CAP;
}

const methodsSchema = z.array(z.enum(METHOD_IDS as [MethodId, ...MethodId[]])).min(1).max(METHOD_IDS.length * 2);
/** What a member may save: known ids only, at least one, none off. */
export function parseMethods(input: unknown, off: ReadonlySet<string>): { methods: MethodId[]; error?: undefined } | { error: "empty" | "unknown" | "retired" } {
  if (Array.isArray(input) && input.length === 0) return { error: "empty" };
  const r = methodsSchema.safeParse(input);
  if (!r.success) return { error: "unknown" };
  if (r.data.some((m) => off.has(m))) return { error: "retired" };
  return { methods: METHOD_IDS.filter((m) => r.data.includes(m)) };
}

// ---- Status (app_state) ----

const statusKey = (id: ExpId) => `method_status:${id}`;
const STATUS_TTL_MS = process.env.NODE_ENV === "test" ? 0 : 60_000;
let statusMemo: { at: number; st: Promise<Statuses> } | null = null;
export const forgetMethodStatus = () => { statusMemo = null; };

/** A method with no stored status: paper, or reserve for a rule held back (ExpRule.reserve). */
const defaultStatus = (id: ExpId): MethodStatus => (expRuleOf(id)!.reserve ? "reserve" : "paper");
/** Stored values: "retired" (stopped), "promoted", "active" (a paper method switched on: a reserve that replaced one, or one an admin restored). */
const fromStored = (id: ExpId, v: string | undefined): MethodStatus => (expRuleOf(id)!.dropped || v === "retired" ? "retired" : v === "promoted" ? "promoted" : v === "active" ? "paper" : defaultStatus(id));

/** Every method's status (robots ask every second, so this is kept a minute). */
export function methodStatuses(): Promise<Statuses> {
  if (statusMemo && Date.now() - statusMemo.at < STATUS_TTL_MS) return statusMemo.st;
  const mine = {
    at: Date.now(),
    st: db.select().from(schema.appState).where(inArray(schema.appState.key, EXP_IDS.map(statusKey))).then((rows) => {
      const stored = new Map(rows.map((r) => [r.key, r.value]));
      return Object.fromEntries(METHOD_IDS.map((id) => [id, id === "core" ? "core" : fromStored(id, stored.get(statusKey(id)))])) as Statuses;
    }),
  };
  statusMemo = mine;
  mine.st.catch(() => { if (statusMemo === mine) statusMemo = null; });
  return mine.st;
}

/** The statuses as they were when a past signal went out: a method stopped since still owns the signals it sent. */
export const asSent = (st: Statuses): Statuses => Object.fromEntries(Object.entries(st).map(([k, x]) => [k, isOff(x) ? "paper" : x])) as Statuses;

/** The methods that send nothing and take no robot orders: stopped or held in reserve. */
export const offOf = (st: Statuses): Set<MethodId> => new Set(METHOD_IDS.filter((m) => isOff(st[m])));
export const retiredMethods = async (): Promise<Set<MethodId>> => offOf(await methodStatuses());

/** Saves a member's robot methods. */
export async function saveMethods(userId: string, input: unknown): Promise<{ error?: "empty" | "unknown" | "retired" }> {
  const r = parseMethods(input, await retiredMethods());
  if (r.error !== undefined) return { error: r.error };
  await db.update(schema.users).set({ methods: r.methods }).where(eq(schema.users.id, userId));
  return {};
}

/** Paper signals on or off for this member (/strategies); the core and promoted methods always come. */
export async function savePaperMuted(userId: string, muted: boolean): Promise<void> {
  await db.update(schema.users).set({ paperMuted: muted }).where(eq(schema.users.id, userId));
}

// ---- Live record and usage ----

/** maxDdR: the deepest fall of the running total R from its high, closed trades in signal order; last: the last 20 trades' R. */
export type LiveStats = { trades: number; wins: number; totalR: number; pf: number | null; maxDdR: number; last: number[] };
export function liveStatsOf(outcomes: readonly Outcome[]): LiveStats {
  let trades = 0, wins = 0, gain = 0, loss = 0, peak = 0, dd = 0;
  const rs: number[] = [];
  for (const o of outcomes) {
    if (o.kind === "OPEN" || o.r === null) continue;
    trades++; rs.push(o.r);
    if (o.r > 0) { wins++; gain += o.r; } else loss -= o.r;
    peak = Math.max(peak, gain - loss); dd = Math.max(dd, peak - (gain - loss));
  }
  return { trades, wins, totalR: Math.round((gain - loss) * 100) / 100, pf: loss > 0 ? Math.round((gain / loss) * 100) / 100 : null, maxDdR: Math.round(dd * 100) / 100, last: rs.slice(-20) };
}

/** "Бодит үр дүн: 12 арилжаа, +3.4R": a method's live record in one line. */
export function recordLine(s: LiveStats, v: Viewer = MN_VIEWER): string {
  const { t } = v;
  if (s.trades === 0) return t("Бодит үр дүн: хаагдсан арилжаа одоохондоо алга", "Live record: no closed trade yet");
  const r = `${s.totalR > 0 ? "+" : ""}${s.totalR.toFixed(1)}R`;
  return t(`Бодит үр дүн: ${s.trades} арилжаа, ${r}`, `Live record: ${s.trades} trades, ${r}`);
}

const M15 = 15 * 6e4;
/** Each method's sent signals since it went live, judged like the signal history (lib/signalHistory). */
export async function methodLiveStats(now: Date): Promise<Record<MethodId, LiveStats>> {
  const from = new Date(Math.min(...METHOD_IDS.map((m) => METHOD_SINCE[m].getTime())));
  const rows = await db.select().from(schema.signals).where(and(gte(schema.signals.sentTo, 0), gte(schema.signals.createdAt, from))).orderBy(schema.signals.createdAt);
  const bars = rows.length ? finalCandles(await loadCandles(SYMBOL, "15min", Math.ceil((now.getTime() - from.getTime()) / M15) + 8), "15min", now) : [];
  const out = {} as Record<MethodId, LiveStats>;
  for (const m of METHOD_IDS) out[m] = liveStatsOf(rows.filter((s) => methodOf(s.setupId) === m && s.createdAt >= METHOD_SINCE[m]).map((s) => signalOutcome(s, bars, now)));
  return out;
}

/** How many members have each method on for the robot. */
export async function methodUsage(): Promise<Record<MethodId, number>> {
  const rows = await db.execute<{ m: string; n: number }>(sql`SELECT m, count(*)::int AS n FROM users, unnest(methods) AS m GROUP BY m`);
  const out = Object.fromEntries(METHOD_IDS.map((m) => [m, 0])) as Record<MethodId, number>;
  for (const r of rows.rows) if ((METHOD_IDS as readonly string[]).includes(r.m)) out[r.m as MethodId] = Number(r.n);
  return out;
}

/** Live total R once a method has MIN_LIVE trades, the backtest's average R before; stopped and reserve ones last. */
export const MIN_LIVE = 10;
export function rankMethods<M extends { id: MethodId; status: MethodStatus; live: LiveStats }>(ms: readonly M[]): M[] {
  const tier = (m: M) => (isOff(m.status) ? 2 : m.live.trades >= MIN_LIVE ? 0 : 1);
  return [...ms].sort((a, b) => tier(a) - tier(b) || (tier(a) === 0 ? b.live.totalR - a.live.totalR : BACKTEST[b.id].avgR - BACKTEST[a.id].avgR));
}

/** Signals a weekday the methods that are sending now give, by the backtest (lab OOS for the paper ones). */
export const expectedPerDay = (st: Statuses, ids: readonly MethodId[] = METHOD_IDS): number =>
  ids.filter((m) => !isOff(st[m])).reduce((s, m) => s + (m === "core" ? BACKTEST.core.perDay : expRuleOf(m)!.oos.perDay), 0);

// ---- Promoting, stopping, replacing ----

/**
 * A paper method is stopped after ≥ 20 closed live trades at a profit factor under 0.9, below −8R in all, or at a live
 * drawdown deeper than its backtest's Monte Carlo 95th-percentile drawdown (`mcDdR`, BACKTEST). The same rules stop a
 * promoted one.
 */
export const RETIRE = { minTrades: 20, minPf: 0.9, minTotalR: -8 } as const;
export const shouldRetire = (s: LiveStats, mcDdR?: number) =>
  (s.trades >= RETIRE.minTrades && s.pf !== null && s.pf < RETIRE.minPf) || s.totalR < RETIRE.minTotalR || (mcDdR !== undefined && s.maxDdR > mcDdR);
/** A paper method is promoted (✅, offered for the robot) at ≥ 30 closed live trades, PF ≥ 1.2 and an average above +0.05R. */
export const PROMOTE = { minTrades: 30, minPf: 1.2, minAvgR: 0.05 } as const;
export const shouldPromote = (s: LiveStats) =>
  s.trades >= PROMOTE.minTrades && (s.pf === null ? s.totalR > 0 : s.pf >= PROMOTE.minPf) && s.totalR / s.trades > PROMOTE.minAvgR;

/** The next lab candidate held in reserve: the best lab out-of-sample average R first. */
export const nextReserve = (st: Statuses): ExpId | null =>
  [...EXP_RULES].filter((r) => st[r.id] === "reserve").sort((a, b) => b.oos.exp - a.oos.exp)[0]?.id ?? null;

/** Sets a method's status; true only for the call that changed it (two runners never both act on it). */
async function changeStatus(id: ExpId, status: "retired" | "active" | "promoted", now: Date): Promise<boolean> {
  const a = schema.appState;
  const rows = await db.insert(a).values({ key: statusKey(id), value: status, updatedAt: now })
    .onConflictDoUpdate({ target: a.key, set: { value: status, updatedAt: now }, setWhere: sql`${a.value} <> ${status}` }).returning({ key: a.key });
  forgetMethodStatus();
  return rows.length > 0;
}

type Send = (chat: string, html: string) => Promise<boolean>;
const rec = (s: LiveStats | null, v: Viewer) => (s ? ` ${recordLine(s, v)}.` : "");
/** The note for a member who got a stopped method's signals; `robot`: it was on their robot, which is moved back to the core. */
export function retiredText(id: ExpId, s: LiveStats | null, v: Viewer = MN_VIEWER, o: { robot?: boolean; replacement?: ExpId | null } = { robot: true }): string {
  const { t } = v;
  const robot = o.robot ? t(" Таны роботын захиалга үндсэн арга руу шилжлээ.", " Your robot's orders are back on the core method.") : "";
  const next = o.replacement ? t(` Оронд нь 🧪 ${methodText(o.replacement, v).name} туршилтад орлоо.`, ` 🧪 ${methodText(o.replacement, v).name} takes its place on paper.`) : "";
  return `⏸ <b>${esc(methodText(id, v).name)}</b>\n${esc(t(`Энэ туршилтын арга зогслоо, дохио нь цаашид ирэхгүй.${rec(s, v)}${robot}${next} Арга барилаа /strategies хуудаснаас өөрчилж болно.`, `This paper method has been stopped; its signals stop too.${rec(s, v)}${robot}${next} You can change your methods on the /strategies page.`))}`;
}
/** The note for a member who got a promoted method's signals. */
export function promotedText(id: ExpId, s: LiveStats | null, v: Viewer = MN_VIEWER): string {
  const { t } = v;
  return `✅ <b>${esc(methodText(id, v).name)}</b>\n${esc(t(`Энэ арга бодит үр дүнгээрээ баталгаажлаа.${rec(s, v)} Роботоороо арилжуулах бол /strategies хуудаснаас асаана уу (хэмжээ ×${EXP_SIZE}).`, `This method has proven itself live.${rec(s, v)} To have your robot trade it, turn it on on the /strategies page (size ×${EXP_SIZE}).`))}`;
}

/** Linked members, oldest first, one per chat, who may be sent a note now. */
async function noteTargets(now: Date): Promise<User[]> {
  const chats = new Set<string>();
  return (await db.select().from(schema.users).where(isNotNull(schema.users.telegramChatId)).orderBy(asc(schema.users.createdAt)))
    .filter((u) => !u.signalsPaused && hasAccess(u, now) && !chats.has(u.telegramChatId!) && !!chats.add(u.telegramChatId!));
}

async function tell(targets: User[], text: (u: User) => string | null, send: Send): Promise<number> {
  let told = 0;
  for (const u of targets) {
    const html = text(u);
    if (html === null) continue;
    try { if (await send(u.telegramChatId!, html)) told++; } catch (e) { console.warn(`[methods] note not sent: ${e instanceof Error ? e.message : e}`); }
    await telegramTiming.sleep(40);
  }
  return told;
}

/**
 * Stops a method: it stops emitting, it leaves every member's robot, the next reserve candidate (if any) takes its
 * place, and each member who was getting its signals is told once. `before`: the statuses before the change.
 */
async function retire(id: ExpId, stats: LiveStats | null, now: Date, send: Send, before: Statuses): Promise<ExpId | null> {
  const targets = await noteTargets(now);
  if (!(await changeStatus(id, "retired", now))) return null;
  const moved = await db.update(schema.users)
    .set({ methods: sql`array_append(array_remove(array_remove(${schema.users.methods}, ${id}), 'core'), 'core')` })
    .where(sql`${id} = ANY(${schema.users.methods})`).returning({ id: schema.users.id });
  const robot = new Set(moved.map((u) => u.id));
  const replacement = nextReserve(before);
  if (replacement) await changeStatus(replacement, "active", now);
  const told = await tell(targets, (u) => (wantsNotice(u, id, before) ? retiredText(id, stats, viewer(prefsOf(u)), { robot: robot.has(u.id), replacement }) : null), send);
  console.log(`[methods] ${id} stopped${replacement ? `, ${replacement} takes its place` : ""}; ${moved.length} robot(s) moved to core, ${told} told`); // i18n-ok: server log, machine reply or research-script name
  return replacement ?? id;
}

async function promote(id: ExpId, stats: LiveStats, now: Date, send: Send, before: Statuses): Promise<boolean> {
  const targets = await noteTargets(now);
  if (!(await changeStatus(id, "promoted", now))) return false;
  const told = await tell(targets, (u) => (wantsNotice(u, id, before) ? promotedText(id, stats, viewer(prefsOf(u))) : null), send);
  console.log(`[methods] ${id} promoted; ${told} told`); // i18n-ok: server log, machine reply or research-script name
  return true;
}

/**
 * The hourly check: each sending paper or promoted method whose live record trips RETIRE is stopped (and replaced from
 * the reserve), each paper one that meets PROMOTE is promoted. Returns how many changed.
 */
export async function reviewMethods(now: Date, send: Send = deliver): Promise<number> {
  const [stats, st0] = await Promise.all([methodLiveStats(now), methodStatuses()]);
  const st = { ...st0 } as Record<MethodId, MethodStatus>;
  let n = 0;
  for (const id of EXP_IDS) {
    if (isOff(st[id])) continue;
    if (shouldRetire(stats[id], BACKTEST[id].mcDdR)) {
      const r = await retire(id, stats[id], now, send, { ...st });
      if (r) { n++; st[id] = "retired"; if (r !== id) st[r] = "paper"; }
    } else if (st[id] === "paper" && shouldPromote(stats[id])) {
      if (await promote(id, stats[id], now, send, { ...st })) { n++; st[id] = "promoted"; }
    }
  }
  return n;
}

async function assertAdmin(adminId: string) {
  const a = await findUserById(adminId);
  if (!a || a.role !== "ADMIN") throw new Error("admin only");
}

/** The admin's stop / restore button. A restored (or reserve) method is sent as paper again; robots opt back in themselves. */
export async function setMethodStatus(adminId: string, id: string, status: "retired" | "active", now: Date, send: Send = deliver): Promise<{ error?: "method" }> {
  await assertAdmin(adminId);
  if (!isExpId(id)) return { error: "method" };
  if (status === "retired") { const st = await methodStatuses(); if (!isOff(st[id])) await retire(id, (await methodLiveStats(now))[id], now, send, st); }
  else await changeStatus(id, "active", now);
  return {};
}

export type MethodRow = { id: MethodId; status: MethodStatus; live: LiveStats; members: number; backtest: Backtest; since: Date };
/** Every method with its live record, backtest and member count, ranked (rankMethods): what /strategies and the admin show. */
export async function methodRows(now: Date): Promise<MethodRow[]> {
  const [live, usage, st] = await Promise.all([methodLiveStats(now), methodUsage(), methodStatuses()]);
  return rankMethods(METHOD_IDS.filter((id) => !expRuleOf(id)?.dropped).map((id) => ({ id, status: st[id], live: live[id], members: usage[id], backtest: BACKTEST[id], since: METHOD_SINCE[id] })));
}

/** A method's tier and status as a badge. */
export function statusBadge(status: MethodStatus, v: Viewer = MN_VIEWER): string {
  const { t } = v;
  return status === "core" ? t("✅ Баталгаатай", "✅ Proven")
    : status === "promoted" ? t("✅ Баталгаажсан", "✅ Proven live")
    : status === "retired" ? t("⏸ Зогсоосон", "⏸ Stopped")
    : status === "reserve" ? t("⏳ Нөөцөд", "⏳ In reserve")
    : t("🧪 Туршилтын", "🧪 Paper");
}

/** A method's card as the page shows it. */
export type MethodCard = {
  id: string; name: string; entry: string; hours: string; badge: string; retired: boolean;
  backtest: string; halves: string; live: string; members: string;
};

const signed = (r: number, d = 2) => `${r > 0 ? "+" : ""}${r.toFixed(d)}R`;

/** The numbers on a method's card, in words (/strategies and /admin/strategies). */
export function methodCardOf(m: MethodRow, v: Viewer): MethodCard {
  const { t } = v;
  const b = m.backtest, l = m.live, text = methodText(m.id, v);
  return {
    id: m.id, name: text.name, entry: text.entry, hours: text.hours, retired: isOff(m.status),
    badge: m.status === "core" ? statusBadge("core", v) : isOff(m.status) ? statusBadge(m.status, v) : `${statusBadge(m.status, v)} · ${t(`хэмжээ ×${EXP_SIZE}`, `size ×${EXP_SIZE}`)}`,
    backtest: t(`${b.n} арилжаа · өдөрт ${b.perDay} · ${b.winPct}% ашигтай · PF ${b.pf} · дундаж ${signed(b.avgR)} · хамгийн их уналт ${b.maxDdR}R`, `${b.n} trades · ${b.perDay} a day · ${b.winPct}% profitable · PF ${b.pf} · average ${signed(b.avgR)} · max drawdown ${b.maxDdR}R`),
    halves: t(`2019–2022: ${signed(b.first.avgR, 3)}, PF ${b.first.pf} · 2023–2026: ${signed(b.second.avgR, 3)}, PF ${b.second.pf} (spread $0.30 тооцсон)`, `2019–2022: ${signed(b.first.avgR, 3)}, PF ${b.first.pf} · 2023–2026: ${signed(b.second.avgR, 3)}, PF ${b.second.pf} (after a $0.30 spread)`),
    live: l.trades === 0
      ? t(`${v.date(m.since)}-аас хойш хаагдсан дохио алга`, `no closed signal since ${v.date(m.since)}`)
      : t(`${v.date(m.since)}-аас хойш ${l.trades} арилжаа, ${l.wins} ашигтай, нийт ${signed(l.totalR, 1)}, PF ${l.pf ?? "—"}`, `${l.trades} trades since ${v.date(m.since)}, ${l.wins} profitable, ${signed(l.totalR, 1)} in all, PF ${l.pf ?? "—"}`),
    members: t(`${m.members} гишүүний робот`, `${m.members} members' robots`),
  };
}

/** Why a signal fired, in one line ("Азийн хүрээг дээш эвдэв, өдрийн + 4ц trend өсөх"). */
export function reasonOf(setupId: string, side: "BUY" | "SELL" | string, v: Viewer = MN_VIEWER): string | null {
  const { t } = v;
  const buy = side === "BUY";
  const trend = buy ? t("өдрийн + 4ц trend өсөх", "daily + 4h trend up") : t("өдрийн + 4ц trend буурах", "daily + 4h trend down");
  const dir = buy ? t("дээш", "up") : t("доош", "down");
  if (setupId === "asian-breakout") return t(`Азийн хүрээг ${dir} эвдэв, ${trend}`, `Broke the Asian range ${dir}, ${trend}`);
  if (setupId === "ny-open-breakout") return t(`Нью-Йоркийн нээлтийн хүрээг ${dir} эвдэв, ${trend}`, `Broke the New York opening range ${dir}, ${trend}`);
  if (setupId === "ny-late-breakout") return t(`Нью-Йоркийн 2 дахь цагийн хүрээг ${dir} эвдэв, ${trend}`, `Broke the New York second-hour range ${dir}, ${trend}`);
  const rule = expRuleOf(setupId);
  return rule ? rule.why(v, buy ? 1 : -1) : null;
}
