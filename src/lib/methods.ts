import "./i18n.server";
import { and, eq, gte, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "./db";
import type { User } from "./db/schema";
import { findUserById } from "./users";
import { SESSION_IDS } from "./setup/sessionRules";
import { EXP_IDS, EXP_SIZE, expRuleOf, isExpId, type ExpId } from "./setup/expRules";
import { finalCandles, loadCandles, SYMBOL } from "./ingest/prices";
import { signalOutcome, type Outcome } from "./signalOutcome";
import { deliver, esc, telegramTiming } from "./telegram";
import { prefsOf } from "./prefsDb";
import { MN_VIEWER, viewer, type Viewer } from "./viewer";

/**
 * Trading methods a member picks on /strategies. "core" is the three session breakouts (setup/sessionRules) that every
 * member has by default; the others are the 🧪 experimental methods (setup/expRules), traded at EXP_SIZE. A member's
 * choice lives in users.methods (default {core}, so nobody who never chose sees a change). An experimental method with
 * a poor live record is retired (reviewMethods): it stops emitting and its members are moved back to the core.
 */
export type MethodId = "core" | ExpId;
export const METHOD_IDS: readonly MethodId[] = ["core", ...EXP_IDS];
export type MethodStatus = "core" | "experimental" | "retired";

/** The record since each method went live: the session rules from 2026-11-27, the experimental ones from launch. */
export const METHOD_SINCE: Record<MethodId, Date> = {
  core: new Date("2026-11-27T00:00:00Z"),
  "exp-ny-orb": new Date("2026-12-03T00:00:00Z"),
  "exp-smc-ob": new Date("2026-12-03T00:00:00Z"),
  "exp-rsi-pullback": new Date("2026-12-03T00:00:00Z"),
};

/** Broker 2019-01 → 2026-11, spread $0.30, halves split at 2023-01-01 (scripts/exp-methods-check.ts, run 2026-12-03). */
export type Backtest = { n: number; perDay: number; winPct: number; pf: number; avgR: number; maxDdR: number; first: { avgR: number; pf: number }; second: { avgR: number; pf: number } };
export const BACKTEST: Record<MethodId, Backtest> = {
  core: { n: 541, perDay: 0.26, winPct: 49.7, pf: 1.43, avgR: 0.18, maxDdR: 14.2, first: { avgR: 0.168, pf: 1.4 }, second: { avgR: 0.188, pf: 1.46 } },
  "exp-ny-orb": { n: 1005, perDay: 0.49, winPct: 51, pf: 1.16, avgR: 0.053, maxDdR: 28.1, first: { avgR: 0.015, pf: 1.04 }, second: { avgR: 0.079, pf: 1.23 } },
  "exp-smc-ob": { n: 371, perDay: 0.18, winPct: 41.8, pf: 1.12, avgR: 0.056, maxDdR: 18.8, first: { avgR: -0.017, pf: 0.97 }, second: { avgR: 0.127, pf: 1.29 } },
  "exp-rsi-pullback": { n: 1479, perDay: 0.72, winPct: 41.6, pf: 1.02, avgR: 0.009, maxDdR: 39.9, first: { avgR: -0.003, pf: 1 }, second: { avgR: 0.019, pf: 1.03 } },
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
  const at = (h: number) => ub(`${String((Math.floor(h) + 8) % 24).padStart(2, "0")}:${h % 1 ? "30" : "00"}`);
  return { name: rule.name(v), entry: rule.entry(v), hours: `${at(rule.from)}–${at(rule.to)} (${zone})` };
}

/** Which method a signal's setup belongs to; null for an id that is neither (an old rule). */
export const methodOf = (setupId: string): MethodId | null =>
  (SESSION_IDS as readonly string[]).includes(setupId) ? "core" : isExpId(setupId) ? setupId : null;

/** A member's methods: the stored ones that exist and are not retired, in catalog order; never empty (core). */
export function activeMethods(stored: readonly string[] | null | undefined, retired: ReadonlySet<string>): MethodId[] {
  const mine = new Set(stored ?? ["core"]);
  const ok = METHOD_IDS.filter((m) => mine.has(m) && !retired.has(m));
  return ok.length ? ok : ["core"];
}

/** Whether a member gets this setup's signals and robot orders. A setup of no known method (an old rule) is not filtered. */
export function wantsMethod(u: Pick<User, "methods"> | { methods?: string[] | null }, setupId: string, retired: ReadonlySet<string>): boolean {
  const m = methodOf(setupId);
  return m === null || activeMethods(u.methods, retired).includes(m);
}

const methodsSchema = z.array(z.enum(METHOD_IDS as [MethodId, ...MethodId[]])).min(1).max(METHOD_IDS.length * 2);
/** What a member may save: known ids only, at least one, none retired. */
export function parseMethods(input: unknown, retired: ReadonlySet<string>): { methods: MethodId[]; error?: undefined } | { error: "empty" | "unknown" | "retired" } {
  if (Array.isArray(input) && input.length === 0) return { error: "empty" };
  const r = methodsSchema.safeParse(input);
  if (!r.success) return { error: "unknown" };
  if (r.data.some((m) => retired.has(m))) return { error: "retired" };
  return { methods: METHOD_IDS.filter((m) => r.data.includes(m)) };
}

// ---- Status (app_state) ----

const statusKey = (id: ExpId) => `method_status:${id}`;
const STATUS_TTL_MS = process.env.NODE_ENV === "test" ? 0 : 60_000;
let statusMemo: { at: number; retired: Promise<Set<MethodId>> } | null = null;
export const forgetMethodStatus = () => { statusMemo = null; };

/** The retired experimental methods (robots ask every second, so this is kept a minute). */
export function retiredMethods(): Promise<Set<MethodId>> {
  if (statusMemo && Date.now() - statusMemo.at < STATUS_TTL_MS) return statusMemo.retired;
  const mine = {
    at: Date.now(),
    retired: db.select().from(schema.appState).where(inArray(schema.appState.key, EXP_IDS.map(statusKey)))
      .then((rows) => new Set(rows.filter((r) => r.value === "retired").map((r) => r.key.slice("method_status:".length) as MethodId))),
  };
  statusMemo = mine;
  mine.retired.catch(() => { if (statusMemo === mine) statusMemo = null; });
  return mine.retired;
}

export const statusOf = (id: MethodId, retired: ReadonlySet<string>): MethodStatus => (id === "core" ? "core" : retired.has(id) ? "retired" : "experimental");

/** Saves a member's choice. */
export async function saveMethods(userId: string, input: unknown): Promise<{ error?: "empty" | "unknown" | "retired" }> {
  const r = parseMethods(input, await retiredMethods());
  if (r.error !== undefined) return { error: r.error };
  await db.update(schema.users).set({ methods: r.methods }).where(eq(schema.users.id, userId));
  return {};
}

// ---- Live record and usage ----

export type LiveStats = { trades: number; wins: number; totalR: number; pf: number | null };
export function liveStatsOf(outcomes: readonly Outcome[]): LiveStats {
  let trades = 0, wins = 0, gain = 0, loss = 0;
  for (const o of outcomes) {
    if (o.kind === "OPEN" || o.r === null) continue;
    trades++;
    if (o.r > 0) { wins++; gain += o.r; } else loss -= o.r;
  }
  return { trades, wins, totalR: Math.round((gain - loss) * 100) / 100, pf: loss > 0 ? Math.round((gain / loss) * 100) / 100 : null };
}

const M15 = 15 * 6e4;
/** Each method's sent signals since it went live, judged like the signal history (lib/signalHistory). */
export async function methodLiveStats(now: Date): Promise<Record<MethodId, LiveStats>> {
  const from = new Date(Math.min(...METHOD_IDS.map((m) => METHOD_SINCE[m].getTime())));
  const rows = await db.select().from(schema.signals).where(and(gte(schema.signals.sentTo, 0), gte(schema.signals.createdAt, from)));
  const bars = rows.length ? finalCandles(await loadCandles(SYMBOL, "15min", Math.ceil((now.getTime() - from.getTime()) / M15) + 8), "15min", now) : [];
  const out = {} as Record<MethodId, LiveStats>;
  for (const m of METHOD_IDS) out[m] = liveStatsOf(rows.filter((s) => methodOf(s.setupId) === m && s.createdAt >= METHOD_SINCE[m]).map((s) => signalOutcome(s, bars, now)));
  return out;
}

/** How many members have each method on. */
export async function methodUsage(): Promise<Record<MethodId, number>> {
  const rows = await db.execute<{ m: string; n: number }>(sql`SELECT m, count(*)::int AS n FROM users, unnest(methods) AS m GROUP BY m`);
  const out = Object.fromEntries(METHOD_IDS.map((m) => [m, 0])) as Record<MethodId, number>;
  for (const r of rows.rows) if ((METHOD_IDS as readonly string[]).includes(r.m)) out[r.m as MethodId] = Number(r.n);
  return out;
}

/** Live total R once a method has MIN_LIVE trades, the backtest's average R before; retired ones last. */
export const MIN_LIVE = 10;
export function rankMethods<M extends { id: MethodId; status: MethodStatus; live: LiveStats }>(ms: readonly M[]): M[] {
  const tier = (m: M) => (m.status === "retired" ? 2 : m.live.trades >= MIN_LIVE ? 0 : 1);
  return [...ms].sort((a, b) => tier(a) - tier(b) || (tier(a) === 0 ? b.live.totalR - a.live.totalR : BACKTEST[b.id].avgR - BACKTEST[a.id].avgR));
}

// ---- Retiring ----

/** An experimental method is retired after ≥ 20 closed live trades at a profit factor under 0.9, or below −8R in all. */
export const RETIRE = { minTrades: 20, minPf: 0.9, minTotalR: -8 } as const;
export const shouldRetire = (s: LiveStats) => (s.trades >= RETIRE.minTrades && s.pf !== null && s.pf < RETIRE.minPf) || s.totalR < RETIRE.minTotalR;

/** Sets a method's status; true only for the call that changed it (two runners never both act on it). */
async function changeStatus(id: ExpId, status: "retired" | "active", now: Date): Promise<boolean> {
  const a = schema.appState;
  const rows = await db.insert(a).values({ key: statusKey(id), value: status, updatedAt: now })
    .onConflictDoUpdate({ target: a.key, set: { value: status, updatedAt: now }, setWhere: sql`${a.value} <> ${status}` }).returning({ key: a.key });
  forgetMethodStatus();
  return rows.length > 0;
}

type Send = (chat: string, html: string) => Promise<boolean>;
export function retiredText(id: ExpId, s: LiveStats | null, v: Viewer = MN_VIEWER): string {
  const { t } = v;
  const rec = s ? t(` Амьд үр дүн: ${s.trades} арилжаа, нийт ${s.totalR > 0 ? "+" : ""}${s.totalR.toFixed(1)}R.`, ` Live record: ${s.trades} trades, ${s.totalR > 0 ? "+" : ""}${s.totalR.toFixed(1)}R in all.`) : "";
  return `⏸ <b>${esc(methodText(id, v).name)}</b>\n${esc(t(`Энэ туршилтын арга зогслоо.${rec} Таны дохио, роботын захиалга үндсэн арга руу шилжлээ. Арга барилаа /strategies хуудаснаас өөрчилж болно.`, `This experimental method has been stopped.${rec} Your signals and robot orders are back on the core method. You can change your methods on the /strategies page.`))}`;
}

/** Retires a method: it stops emitting, its members are moved back to the core, and each linked member is told once. */
async function retire(id: ExpId, stats: LiveStats | null, now: Date, send: Send): Promise<number> {
  if (!(await changeStatus(id, "retired", now))) return 0;
  const members = await db.update(schema.users)
    .set({ methods: sql`array_append(array_remove(array_remove(${schema.users.methods}, ${id}), 'core'), 'core')` })
    .where(sql`${id} = ANY(${schema.users.methods})`).returning();
  let told = 0;
  const chats = new Set<string>();
  for (const u of members.filter((x) => x.telegramChatId).sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())) {
    if (chats.has(u.telegramChatId!)) continue;
    chats.add(u.telegramChatId!);
    try { if (await send(u.telegramChatId!, retiredText(id, stats, viewer(prefsOf(u))))) told++; } catch (e) { console.warn(`[methods] retire note not sent: ${e instanceof Error ? e.message : e}`); }
    await telegramTiming.sleep(40);
  }
  console.log(`[methods] ${id} retired; ${members.length} member(s) moved to core, ${told} told`); // i18n-ok: server log, machine reply or research-script name
  return members.length;
}

/** The hourly check: every experimental method still on whose live record trips RETIRE is retired. Returns how many. */
export async function reviewMethods(now: Date, send: Send = deliver): Promise<number> {
  const [stats, retired] = await Promise.all([methodLiveStats(now), retiredMethods()]);
  let n = 0;
  for (const id of EXP_IDS) if (!retired.has(id) && shouldRetire(stats[id])) { await retire(id, stats[id], now, send); n++; }
  return n;
}

async function assertAdmin(adminId: string) {
  const a = await findUserById(adminId);
  if (!a || a.role !== "ADMIN") throw new Error("admin only");
}

/** The admin's retire / restore button. A restored method starts emitting again; members opt back in themselves. */
export async function setMethodStatus(adminId: string, id: string, status: "retired" | "active", now: Date, send: Send = deliver): Promise<{ error?: "method" }> {
  await assertAdmin(adminId);
  if (!isExpId(id)) return { error: "method" };
  if (status === "retired") await retire(id, (await methodLiveStats(now))[id], now, send);
  else await changeStatus(id, "active", now);
  return {};
}

export type MethodRow = { id: MethodId; status: MethodStatus; live: LiveStats; members: number; backtest: Backtest; since: Date };
/** Every method with its live record, backtest and member count, ranked (rankMethods): what /strategies and the admin show. */
export async function methodRows(now: Date): Promise<MethodRow[]> {
  const [live, usage, retired] = await Promise.all([methodLiveStats(now), methodUsage(), retiredMethods()]);
  return rankMethods(METHOD_IDS.map((id) => ({ id, status: statusOf(id, retired), live: live[id], members: usage[id], backtest: BACKTEST[id], since: METHOD_SINCE[id] })));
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
    id: m.id, name: text.name, entry: text.entry, hours: text.hours, retired: m.status === "retired",
    badge: m.status === "core" ? t("✅ Үндсэн", "✅ Core") : m.status === "retired" ? t("⏸ Зогсоосон", "⏸ Stopped") : t(`🧪 Туршилтын · хэмжээ ×${EXP_SIZE}`, `🧪 Experimental · size ×${EXP_SIZE}`),
    backtest: t(`${b.n} арилжаа · өдөрт ${b.perDay} · ${b.winPct}% ашигтай · PF ${b.pf} · дундаж ${signed(b.avgR)} · хамгийн их уналт ${b.maxDdR}R`, `${b.n} trades · ${b.perDay} a day · ${b.winPct}% profitable · PF ${b.pf} · average ${signed(b.avgR)} · max drawdown ${b.maxDdR}R`),
    halves: t(`2019–2022: ${signed(b.first.avgR, 3)}, PF ${b.first.pf} · 2023–2026: ${signed(b.second.avgR, 3)}, PF ${b.second.pf} (spread $0.30 тооцсон)`, `2019–2022: ${signed(b.first.avgR, 3)}, PF ${b.first.pf} · 2023–2026: ${signed(b.second.avgR, 3)}, PF ${b.second.pf} (after a $0.30 spread)`),
    live: l.trades === 0
      ? t(`${v.date(m.since)}-аас хойш хаагдсан дохио алга`, `no closed signal since ${v.date(m.since)}`)
      : t(`${v.date(m.since)}-аас хойш ${l.trades} арилжаа, ${l.wins} ашигтай, нийт ${signed(l.totalR, 1)}, PF ${l.pf ?? "—"}`, `${l.trades} trades since ${v.date(m.since)}, ${l.wins} profitable, ${signed(l.totalR, 1)} in all, PF ${l.pf ?? "—"}`),
    members: t(`${m.members} гишүүн`, `${m.members} members`),
  };
}
