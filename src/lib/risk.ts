import "./i18n.server";
import { and, eq, isNull, sql } from "drizzle-orm";
import { db, schema } from "./db";
import { deliver } from "./telegram";
import { sendPush, type PushMessage } from "./push";
import { prefsOf } from "./prefsDb";
import { viewer, type Viewer } from "./viewer";
import { findUserById } from "./users";
import { PROP_OFF_SERVER, PROP_ROBOT_VERSION, type PropFields } from "./bot/live";
import type { RiskView } from "@/components/RiskCard";

/**
 * The risk manager ("prop firm mode"). A member sets, per MT5 account, the rules of their prop-firm challenge:
 * - a daily loss limit (% or $): measured from the day's start (its balance, its equity, or the higher of the two),
 *   the % taken of the initial balance or of that day's start; the day starts at a reset hour in a chosen clock;
 * - an overall loss limit (% or $ of the initial balance, static);
 * - whether open trades count (equity) or only closed ones (balance); an optional profit target (% or $, on balance);
 * - a safety buffer: at blockAt% of a limit the robot opens nothing new, at closeAt% it closes everything and stops.
 * The robot gets the limits in every command and enforces them on the computer; the server checks every report too
 * and stops the bot (the usual Stop) at closeAt%. Notices: at 70% and at blockAt% of each limit (once a day each), and
 * when the bot stops on a limit. A daily stop clears with the next day; an overall stop holds until the rules change.
 */
/** The one switch for prop firm mode (shortcut: on for every member; tie it to the Pro plan here once that plan exists). */
export const PROP_FIRM_MODE = true;

export type Unit = "PCT" | "USD";
export type DailyBase = "BALANCE" | "EQUITY" | "HIGHER";
export type PctOf = "INITIAL" | "DAY";
export type ResetZone = "SERVER" | "CET" | "UTC";
export const UNITS: Unit[] = ["PCT", "USD"];
export const DAILY_BASES: DailyBase[] = ["BALANCE", "EQUITY", "HIGHER"];
export const PCT_OFS: PctOf[] = ["INITIAL", "DAY"];
export const RESET_ZONES: ResetZone[] = ["SERVER", "CET", "UTC"];

export type RiskInput = {
  accountSize: number;
  dailyLoss: number; dailyUnit: Unit; dailyPctOf: PctOf; dailyBase: DailyBase;
  maxLoss: number; maxUnit: Unit;
  profitTarget: number | null; targetUnit: Unit;
  countOpen: boolean; blockAt: number; closeAt: number;
  resetHour: number; resetZone: ResetZone;
  template: string | null; closeOnBreach: boolean;
};
export type RiskRule = RiskInput & { dayKey: string; dayStartEquity: number; dayStartBalance: number; warned: string; breach: string | null };
export type RiskEvent = "daily_70" | "daily_block" | "daily_stop" | "max_70" | "max_block" | "max_stop" | "target";
/** The first notice, before the buffer. */
export const ALERT_AT = 70;
export const DEFAULT_RULES: Omit<RiskInput, "accountSize" | "template"> = {
  dailyLoss: 5, dailyUnit: "PCT", dailyPctOf: "INITIAL", dailyBase: "BALANCE", maxLoss: 10, maxUnit: "PCT",
  profitTarget: 10, targetUnit: "PCT", countOpen: true, blockAt: 85, closeAt: 95, resetHour: 0, resetZone: "SERVER", closeOnBreach: true,
};

/**
 * Firm templates, to fill the form in one click. Firms change their rules, so each says when and where it was checked,
 * and whether every value was confirmed on the firm's own page (verified) or is the commonly quoted one (not verified).
 * Values stay editable; the card tells members to check their firm's current rules.
 */
export type Template = Omit<RiskInput, "accountSize" | "template" | "closeOnBreach"> & { id: string; name: string; checkedOn: string; source: string; verified: boolean };
export const TEMPLATES: Template[] = [
  // ftmo.com/en/trading-objectives (2-Step, read 2026-11-29): daily 5% of the initial capital below the balance at
  // 00:00 CE(S)T, on equity; max loss 10% static below the initial capital; target 10% (Verification: 5%).
  { id: "ftmo", name: "FTMO 2-Step", ...DEFAULT_RULES, dailyLoss: 5, dailyPctOf: "INITIAL", dailyBase: "BALANCE", maxLoss: 10, profitTarget: 10, resetZone: "CET", checkedOn: "2026-11-29", source: "https://ftmo.com/en/trading-objectives/", verified: true },
  // the5ers.com/high-stakes and /faqs (read 2026-11-29): daily 5% of the higher of the previous day's closing balance
  // or equity, reset 00:00 server time; max loss 10% of the initial balance; target step 1 10%, step 2 5%.
  // The $100K tier is 4% / 8%.
  { id: "the5ers", name: "The5ers High Stakes", ...DEFAULT_RULES, dailyLoss: 5, dailyPctOf: "DAY", dailyBase: "HIGHER", maxLoss: 10, profitTarget: 10, resetZone: "SERVER", checkedOn: "2026-11-29", source: "https://the5ers.com/high-stakes/", verified: true },
  // help.fundednext.com (read 2026-11-29): Stellar 2-Step daily 5% of the initial balance, closed + open trades since
  // 00:00 server time (GMT+2/+3), so from the day's start balance; max loss 10% of the initial balance. fundednext.com
  // (same day): Phase 1 target 8%, Phase 2 5%.
  { id: "fundednext", name: "FundedNext Stellar 2-Step", ...DEFAULT_RULES, dailyLoss: 5, dailyPctOf: "INITIAL", dailyBase: "BALANCE", maxLoss: 10, profitTarget: 8, resetZone: "SERVER", checkedOn: "2026-11-29", source: "https://help.fundednext.com/en/articles/8019811-what-is-the-maximum-daily-loss-rule", verified: true },
  // fundingpips.com refused automated reads (HTTP 429) on 2026-11-29: the commonly quoted 2-Step values (daily 5% of the
  // higher of the day's start balance or equity, max 10%, target 8%), not verified.
  { id: "fundingpips", name: "Funding Pips 2-Step", ...DEFAULT_RULES, dailyLoss: 5, dailyPctOf: "INITIAL", dailyBase: "HIGHER", maxLoss: 10, profitTarget: 8, resetZone: "SERVER", checkedOn: "2026-11-29", source: "https://fundingpips.com/", verified: false },
];

// ---- the day ----

const ZONE_TZ: Record<ResetZone, string> = {
  CET: "Europe/Prague",
  // shortcut: most prop-firm brokers' servers run on GMT+2/+3 (EET with EU summer time); a robot v3.96+ reports its own
  // server's day, which wins. Only an older robot is measured on this guess.
  SERVER: "Europe/Athens",
  UTC: "UTC",
};
const offFmt = new Map<string, Intl.DateTimeFormat>();
/** How far the zone's clock is ahead of UTC at that instant, in minutes. */
export function zoneOffsetMin(tz: string, at: Date): number {
  let f = offFmt.get(tz);
  if (!f) { f = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }); offFmt.set(tz, f); }
  const p: Record<string, number> = {};
  for (const x of f.formatToParts(at)) if (x.type !== "literal") p[x.type] = Number(x.value);
  const wall = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return Math.round((wall - Math.floor(at.getTime() / 1000) * 1000) / 6e4);
}
/** The start of the trading day `now` falls in (UTC unix seconds): the last resetHour:00 on the zone's clock. */
export function dayStartAt(zone: ResetZone, hour: number, now: Date): number {
  const off = zoneOffsetMin(ZONE_TZ[zone], now) * 6e4;
  const shifted = now.getTime() + off - hour * 36e5;
  return (Math.floor(shifted / 864e5) * 864e5 + hour * 36e5 - off) / 1000;
}

// ---- the reading ----

/** What a report says about the account. day/dayBalance/dayEquity come from robot v3.96+ (its own day start). */
export type Account = { balance: number; equity: number; day?: number; dayBalance?: number; dayEquity?: number; guard?: string };
type Bar = { used: number; limit: number; pct: number };
const round = (x: number) => Math.round(x * 100) / 100;
const share = (used: number, limit: number) => (limit > 0 ? Math.max(0, (used / limit) * 100) : 0);
const bar = (used: number, limit: number): Bar => ({ used: round(used), limit: round(limit), pct: Math.round(share(used, limit)) });

/** The dollar limits of a rule on a day whose start is `base` (the daily one depends on it when the % is of the day). */
export function limitsOf(rule: RiskInput, base: number) {
  const daily = rule.dailyUnit === "USD" ? rule.dailyLoss : (rule.dailyLoss / 100) * (rule.dailyPctOf === "DAY" ? base : rule.accountSize);
  const max = rule.maxUnit === "USD" ? rule.maxLoss : (rule.maxLoss / 100) * rule.accountSize;
  const goal = rule.profitTarget ? (rule.targetUnit === "USD" ? rule.profitTarget : (rule.profitTarget / 100) * rule.accountSize) : 0;
  return { daily, max, goal };
}

const level = (pct: number, rule: RiskInput) => (pct >= rule.closeAt ? "stop" : pct >= rule.blockAt ? "block" : pct >= ALERT_AT ? "70" : null);

/** Where the account stands against its limits now, and which levels it is at. */
export function riskReading(rule: RiskRule, a: Account, now: Date) {
  const dayKey = String(a.day ?? dayStartAt(rule.resetZone, rule.resetHour, now));
  const same = rule.dayKey === dayKey;
  const dayStartBalance = (a.dayBalance ?? 0) > 0 ? a.dayBalance! : same && rule.dayStartBalance > 0 ? rule.dayStartBalance : a.balance;
  const dayStartEquity = (a.dayEquity ?? 0) > 0 ? a.dayEquity! : same && rule.dayStartEquity > 0 ? rule.dayStartEquity : a.equity;
  const base = rule.dailyBase === "BALANCE" ? dayStartBalance : rule.dailyBase === "EQUITY" ? dayStartEquity : Math.max(dayStartBalance, dayStartEquity);
  const now$ = rule.countOpen ? a.equity : a.balance;
  const lim = limitsOf(rule, base);
  const dUsed = Math.max(0, base - now$), mUsed = Math.max(0, rule.accountSize - now$);
  const made = a.balance - rule.accountSize; // a target counts closed trades only, as the firms do
  const events: RiskEvent[] = [];
  const d = a.guard === "PROP_DAY" ? "stop" : level(share(dUsed, lim.daily), rule); // the robot closed on its own reading
  const m = a.guard === "PROP_MAX" ? "stop" : level(share(mUsed, lim.max), rule);
  if (m) events.push(`max_${m}` as RiskEvent);
  if (d) events.push(`daily_${d}` as RiskEvent);
  if (lim.goal > 0 && made >= lim.goal) events.push("target");
  return {
    dayKey, dayStartEquity, dayStartBalance,
    daily: bar(dUsed, lim.daily),
    max: bar(mUsed, lim.max),
    target: lim.goal > 0 ? { made: round(made), goal: round(lim.goal), pct: Math.min(100, Math.round(share(made, lim.goal))), left: round(Math.max(0, lim.goal - made)) } : null,
    events,
  };
}
export type RiskReading = ReturnType<typeof riskReading>;

/** The limits as the robot reads them (robot v3.96+; older ones ignore them). The robot does the day itself. */
export function propFields(rule: RiskInput | null, now: Date): PropFields {
  if (!PROP_FIRM_MODE || !rule) return { pOn: false, pDaily: 0, pDailyPct: 0, pBase: 0, pSize: 0, pMax: 0, pOpen: true, pBlock: 0, pClose: 0, pHour: 0, pOff: PROP_OFF_SERVER, pCloseAll: false };
  const lim = limitsOf(rule, 0);
  const ofDay = rule.dailyUnit === "PCT" && rule.dailyPctOf === "DAY";
  return {
    pOn: true, pDaily: ofDay ? 0 : round(lim.daily), pDailyPct: ofDay ? rule.dailyLoss : 0, pBase: DAILY_BASES.indexOf(rule.dailyBase),
    pSize: rule.accountSize, pMax: round(lim.max), pOpen: rule.countOpen, pBlock: rule.blockAt, pClose: rule.closeAt,
    pHour: rule.resetHour, pOff: rule.resetZone === "SERVER" ? PROP_OFF_SERVER : zoneOffsetMin(ZONE_TZ[rule.resetZone], now), pCloseAll: rule.closeOnBreach,
  };
}

/**
 * Every robot report checks its account's rule, so rules are kept in memory for a short while (per server instance).
 * Saving or removing a rule here forgets it at once; on other instances it is re-read within ruleTtlMs.
 * Swapped in tests (0 = always read).
 */
export const riskTiming = { ruleTtlMs: process.env.NODE_ENV === "test" ? 0 : 30_000 };
const ruleMemo = new Map<string, { at: number; rule: RiskRule | null }>();
const MAX_MEMO = 10_000;
const memoKey = (userId: string, login: string) => `${userId}:${login}`;
export const forgetRiskRule = (userId: string, login: string) => { ruleMemo.delete(memoKey(userId, login)); };
export const forgetRiskRules = () => ruleMemo.clear();
function remember(userId: string, login: string, rule: RiskRule | null): void {
  const key = memoKey(userId, login);
  ruleMemo.delete(key);
  ruleMemo.set(key, { at: Date.now(), rule });
  while (ruleMemo.size > MAX_MEMO) ruleMemo.delete(ruleMemo.keys().next().value as string);
}
async function cachedRule(userId: string, login: string): Promise<RiskRule | null> {
  const hit = ruleMemo.get(memoKey(userId, login));
  if (hit && Date.now() - hit.at < riskTiming.ruleTtlMs) return hit.rule;
  const rule = await getRiskRule(userId, login);
  if (riskTiming.ruleTtlMs > 0) remember(userId, login, rule);
  return rule;
}

export type RiskError = "accountSize" | "dailyLoss" | "maxLoss" | "profitTarget" | "buffer" | "reset";
export async function saveRiskRule(userId: string, login: string, input: RiskInput): Promise<{ error?: RiskError }> {
  const ok = (x: number, lo: number, hi: number) => Number.isFinite(x) && x > lo && x <= hi;
  const i = input;
  if (!ok(i.accountSize, 0, 1e9)) return { error: "accountSize" };
  if (!UNITS.includes(i.dailyUnit) || !PCT_OFS.includes(i.dailyPctOf) || !DAILY_BASES.includes(i.dailyBase) || !ok(i.dailyLoss, 0, i.dailyUnit === "USD" ? i.accountSize : 50)) return { error: "dailyLoss" };
  const lim = limitsOf(i, i.accountSize);
  if (!UNITS.includes(i.maxUnit) || !ok(i.maxLoss, 0, i.maxUnit === "USD" ? i.accountSize : 100) || lim.max < lim.daily - 1e-9) return { error: "maxLoss" };
  if (!UNITS.includes(i.targetUnit) || (i.profitTarget !== null && !ok(i.profitTarget, 0, i.targetUnit === "USD" ? 1e9 : 1000))) return { error: "profitTarget" };
  if (!ok(i.blockAt, 0, 100) || !ok(i.closeAt, 0, 100) || i.closeAt < i.blockAt) return { error: "buffer" };
  if (!Number.isInteger(i.resetHour) || i.resetHour < 0 || i.resetHour > 23 || !RESET_ZONES.includes(i.resetZone)) return { error: "reset" };
  const template = TEMPLATES.some((t) => t.id === i.template) ? i.template : null;
  const values = { ...i, template, breach: null, warned: "", updatedAt: new Date() };
  await db.insert(schema.riskRules).values({ userId, login, ...values })
    .onConflictDoUpdate({ target: [schema.riskRules.userId, schema.riskRules.login], set: values });
  forgetRiskRule(userId, login);
  return {};
}

export async function deleteRiskRule(userId: string, login: string): Promise<void> {
  await db.delete(schema.riskRules).where(and(eq(schema.riskRules.userId, userId), eq(schema.riskRules.login, login)));
  forgetRiskRule(userId, login);
}

export async function getRiskRule(userId: string, login: string): Promise<RiskRule | null> {
  const [r] = await db.select().from(schema.riskRules).where(and(eq(schema.riskRules.userId, userId), eq(schema.riskRules.login, login)));
  if (!r) return null;
  const { userId: _u, login: _l, updatedAt: _t, ...rule } = r;
  void _u; void _l; void _t;
  return rule as RiskRule;
}

/** The Robot page's risk card for an account: its rule and, once the robot reported, the meters as of its last report. */
export async function riskViewFor(userId: string, live: { account: string; balance: number | null; equity: number | null; robotVersion?: number | null }): Promise<RiskView | null> {
  if (!PROP_FIRM_MODE || !live.account) return null;
  const rule = await getRiskRule(userId, live.account);
  const day = rule?.dayKey && /^\d+$/.test(rule.dayKey) ? Number(rule.dayKey) : undefined;
  const reading = rule && live.equity && day !== undefined ? riskReading(rule, { balance: live.balance ?? live.equity, equity: live.equity, day }, new Date()) : null;
  const { dayKey: _k, dayStartEquity: _e, dayStartBalance: _b, warned: _w, breach: _br, ...input } = rule ?? ({} as RiskRule);
  void _k; void _e; void _b; void _w; void _br;
  return {
    login: live.account,
    rule: rule ? input : null,
    reading: reading && { daily: reading.daily, max: reading.max, target: reading.target },
    // as of the last report: a daily stop belongs to the day that report was in
    breach: rule?.breach === "RISK_MAX" ? "RISK_MAX" : rule && rule.breach === `RISK_DAILY:${rule.dayKey}` ? "RISK_DAILY" : null,
    oldRobot: !!rule && live.robotVersion != null && live.robotVersion < PROP_ROBOT_VERSION,
  };
}

const usd = (x: number) => `$${Math.abs(x).toFixed(2)}`;
/** The notice for an event (Telegram HTML; the first line is the notification title). */
export function riskText(e: RiskEvent, r: RiskReading, rule: Pick<RiskInput, "blockAt" | "closeOnBreach">, v: Viewer): string {
  const { t } = v;
  const closing = rule.closeOnBreach;
  const d = t(`Өнөөдөр −${usd(r.daily.used)} / ${usd(r.daily.limit)} (${r.daily.pct}%).`, `Today −${usd(r.daily.used)} of ${usd(r.daily.limit)} (${r.daily.pct}%).`);
  const m = t(`Нийт −${usd(r.max.used)} / ${usd(r.max.limit)} (${r.max.pct}%).`, `Overall −${usd(r.max.used)} of ${usd(r.max.limit)} (${r.max.pct}%).`);
  const block = t(`${rule.blockAt}%-д хүрвэл робот шинэ арилжаа нээхгүй.`, `At ${rule.blockAt}% the robot opens no new trades.`);
  switch (e) {
    case "daily_70": return [t(`⚠️ <b>Өдрийн хязгаарын ${ALERT_AT}% ашиглагдлаа</b>`, `⚠️ <b>${ALERT_AT}% of today's loss limit used</b>`), d, block].join("\n");
    case "max_70": return [t(`⚠️ <b>Нийт хязгаарын ${ALERT_AT}% ашиглагдлаа</b>`, `⚠️ <b>${ALERT_AT}% of the overall loss limit used</b>`), m, block].join("\n");
    case "daily_block": return [t(`🟠 <b>Өдрийн хязгаарын ${rule.blockAt}%: шинэ арилжаа нээхгүй</b>`, `🟠 <b>${rule.blockAt}% of today's loss limit: no new trades</b>`), d, t("Нээлттэй арилжаа хэвээр. Маргааш дахин нээж эхэлнэ.", "Open trades are kept. New trades resume tomorrow.")].join("\n");
    case "max_block": return [t(`🟠 <b>Нийт хязгаарын ${rule.blockAt}%: шинэ арилжаа нээхгүй</b>`, `🟠 <b>${rule.blockAt}% of the overall loss limit: no new trades</b>`), m, t("Нээлттэй арилжаа хэвээр.", "Open trades are kept.")].join("\n");
    case "daily_stop": return [t("⛔ <b>Өдрийн хязгаар: робот зогслоо</b>", "⛔ <b>Daily limit: the robot has stopped</b>"), d, t(`Робот өнөөдөртөө зогслоо${closing ? ", нээлттэй арилжааг нь хааж байна" : ""}. Маргааш дахин асааж болно.`, `The robot has stopped for the day${closing ? " and is closing its open trades" : ""}. It can run again tomorrow.`)].join("\n");
    case "max_stop": return [t("⛔ <b>Нийт хязгаар: робот зогслоо</b>", "⛔ <b>Overall limit: the robot has stopped</b>"), m, t(`Робот зогслоо${closing ? ", нээлттэй арилжааг нь хааж байна" : ""}. Дүрмээ шинэчилтэл дахин асахгүй.`, `The robot has stopped${closing ? " and is closing its open trades" : ""}. It stays off until you update the rules.`)].join("\n");
    case "target": return [t("🎯 <b>Ашгийн зорилтод хүрлээ</b>", "🎯 <b>Profit target reached</b>"), t(`+${usd(r.target?.made ?? 0)} / ${usd(r.target?.goal ?? 0)}.`, `+${usd(r.target?.made ?? 0)} of ${usd(r.target?.goal ?? 0)}.`)].join("\n");
  }
}

type Deps = { send?: (chat: string, html: string) => Promise<boolean>; push?: (userId: string, msg: PushMessage) => Promise<number> };
/** fields: the limits for the robot's command; absent when the check failed, so the robot keeps the last ones it had. */
export type RiskVerdict = { stop: boolean; closeAll: boolean; reason?: "RISK_DAILY" | "RISK_MAX"; fields?: PropFields };

type RiskState = Pick<RiskRule, "dayKey" | "dayStartEquity" | "dayStartBalance" | "warned" | "breach">;

/** The rule's day, notices and stop after this reading, and the notices that are new. */
function nextState(rule: RiskRule, r: RiskReading): { state: RiskState; fresh: RiskEvent[]; closeNow: boolean } {
  const day = r.dayKey;
  const warned = new Set(rule.warned.split(",").filter((w) => w && (!w.includes(":") || w.endsWith(`:${day}`))));
  let breach = rule.breach === "RISK_MAX" || rule.breach === `RISK_DAILY:${day}` ? rule.breach : null;
  const fresh: RiskEvent[] = [];
  let closeNow = false;
  if (!breach) {
    if (r.events.includes("max_stop")) { breach = "RISK_MAX"; fresh.push("max_stop"); closeNow = rule.closeOnBreach; }
    else if (r.events.includes("daily_stop")) { breach = `RISK_DAILY:${day}`; fresh.push("daily_stop"); closeNow = rule.closeOnBreach; }
  }
  if (!breach) {
    for (const lim of ["daily", "max"] as const) {
      const e = r.events.find((x) => x.startsWith(`${lim}_`));
      // a higher level counts the lower ones as told: falling back from the buffer does not send the 70% notice
      const levels = e === `${lim}_block` ? [`${lim}_70`, `${lim}_block`] : e === `${lim}_70` ? [`${lim}_70`] : [];
      if (levels.length && !warned.has(`${e}:${day}`)) { fresh.push(e as RiskEvent); for (const l of levels) warned.add(`${l}:${day}`); }
    }
  }
  if (r.events.includes("target") && !warned.has("target")) { warned.add("target"); fresh.push("target"); }
  return { state: { dayKey: day, dayStartEquity: r.dayStartEquity, dayStartBalance: r.dayStartBalance, warned: [...warned].join(","), breach }, fresh, closeNow };
}

const sameState = (a: RiskState, b: RiskState) => a.dayKey === b.dayKey && a.dayStartEquity === b.dayStartEquity && a.dayStartBalance === b.dayStartBalance && a.warned === b.warned && a.breach === b.breach;

/**
 * On each robot report: update the day, send what is new, say whether the bot must stop (and close), and give the
 * limits for the robot. Nothing is written while nothing changes. A change is written only if the row still holds what
 * this reading started from, so when two server instances see the same breach at once, only the one whose write lands
 * sends the notice; the other reads the rule again and finds nothing new.
 */
export async function applyRisk(userId: string, login: string, account: Account, now: Date, deps: Deps = {}): Promise<RiskVerdict> {
  let rule = PROP_FIRM_MODE ? await cachedRule(userId, login) : null;
  if (!rule || !(account.equity > 0)) return { stop: false, closeAll: false, fields: propFields(rule, now) };
  let r = riskReading(rule, account, now);
  let next = nextState(rule, r);
  for (let attempt = 0; !sameState(next.state, rule) && attempt < 2; attempt++) {
    const rr = schema.riskRules;
    const [won] = await db.update(rr).set({ ...next.state, updatedAt: now })
      .where(and(
        eq(rr.userId, userId), eq(rr.login, login),
        eq(rr.dayKey, rule.dayKey), eq(rr.dayStartEquity, rule.dayStartEquity), eq(rr.dayStartBalance, rule.dayStartBalance), eq(rr.warned, rule.warned),
        rule.breach === null ? isNull(rr.breach) : eq(rr.breach, rule.breach),
      )).returning({ one: sql<number>`1` });
    if (won) {
      const saved: RiskRule = { ...rule, ...next.state };
      if (riskTiming.ruleTtlMs > 0) remember(userId, login, saved);
      rule = saved;
      await announce(userId, next.fresh, r, rule, deps);
      break;
    }
    // changed elsewhere (another instance, or the member saved new rules): start again from what is stored
    forgetRiskRule(userId, login);
    const stored = await cachedRule(userId, login);
    if (!stored) return { stop: false, closeAll: false, fields: propFields(null, now) };
    rule = stored;
    r = riskReading(rule, account, now);
    next = nextState(rule, r);
    if (sameState(next.state, rule)) break;
  }
  const fields = propFields(rule, now);
  const breach = next.state.breach;
  if (!breach) return { stop: false, closeAll: false, fields };
  return { stop: true, closeAll: next.closeNow, reason: breach === "RISK_MAX" ? "RISK_MAX" : "RISK_DAILY", fields };
}

async function announce(userId: string, fresh: RiskEvent[], r: RiskReading, rule: RiskInput, deps: Deps): Promise<void> {
  if (!fresh.length) return;
  const u = await findUserById(userId);
  if (!u) return;
  const v = viewer(prefsOf(u));
  for (const e of fresh) {
    const html = riskText(e, r, rule, v);
    if (u.telegramChatId) await (deps.send ?? deliver)(u.telegramChatId, html).catch(() => false);
    const [title, ...body] = html.split("\n").map((l) => l.replace(/<[^>]+>/g, ""));
    await (deps.push ?? sendPush)(userId, { title, body: body.join(" "), url: "/bot#risk", tag: `risk-${e}` }).catch(() => 0);
  }
}
