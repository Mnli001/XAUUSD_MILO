import { and, eq, max } from "drizzle-orm";
import { db, schema } from "../db";
import type { Candle } from "../analysis/indicators";
import { SESSION_IDEAS, RECORD_BALANCE, ideaContext, ideaTrades } from "../bot/ideas";
import { loadBacktestData } from "../bot/run";
import { finalCandles, loadCandles, SYMBOL } from "../ingest/prices";
import { type AsianScores, type SetupHistory, type SetupNow, historyOf, off, rangeSetup } from "./setups";
import { type SessionId, type SessionRule, SESSION_IDS, SESSION_RULES, hourUtc } from "./sessionRules";
import { type ExpId, EXP_IDS, EXP_RULES, expSetup, expTrades, isExpId } from "./expRules";
import { QUALITY_BARS, QUALITY_ON, type QualityMethod, qualitySkips, skipKey } from "./quality";
import { MN_VIEWER, type Viewer } from "../viewer";

export type Setup = SetupNow & {
  id: SessionId;
  name: string;
  rule: string; // the whole rule in a sentence or two
  history: SetupHistory; // every stored year
  recent: SetupHistory; // the last 12 months
};
/** An experimental method read now (lib/setup/expRules), with its record replayed on the stored candles. */
export type ExpSetup = Omit<Setup, "id"> & { id: ExpId };
export type AnySetup = Setup | ExpSetup;
/**
 * The Asian rule replayed in the MT5 Strategy Tester on one broker's own history: dated research, NOT the site's live
 * record and not what the site trades today. The run differs from the live rule: no news filter (release times do
 * not reach the tester), the robot's tester entry filter on, the broker's server-time candles, and all three session
 * tools run together. Kept beside the site's own replay so the short, strong period is not read as the whole story;
 * show it with `note` and `checkedOn` so it reads as a dated research result.
 */
export const BROKER_RECORD = {
  n: 209, winPct: 48, avgR: 0.212, profitFactor: 1.44, // the Asian rule with its 12:00 UTC entry window (scripts/asian-improve-research.ts)
  from: "2019-01", to: "2026-11", source: "MT5 broker XAUUSD", checkedOn: "2026-11-26",
  kind: "research" as const, // a tester result, not trades the site made
  method: "MT5 Strategy Tester, 1-minute OHLC, broker spread",
  note: "MT5 tester, 2019–2026, without the news filter", // the short English label (siteCopy BrokerRecord.note)
  noteText: { mn: "MT5 tester, 2019–2026, мэдээний шүүлтүүргүй, tester-ийн орох шүүлтүүртэй, broker-ын серверийн цагийн лаагаар. Судалгааны үр дүн, бодит арилжаа биш.", en: "MT5 tester, 2019–2026, without the news filter, with the tester's entry filter on, on the broker's server-time candles. A research result, not live trades." },
} as const;

export type SetupsView = {
  setups: Setup[]; candles: Candle[]; lastCandleAt: Date | null; historyFrom: Date | null;
  /** The daily and 4-hour trend scores (−100…100) the setups read now, from the newest closed bars. */
  trend?: { daily: number | null; h4: number | null };
  /** The experimental methods (members opt in on /strategies); the pages built on `setups` never see them. */
  exp?: ExpSetup[];
};

const M15 = 15 * 6e4;
const CHART_BARS = 128; // 32 hours of 15-minute candles
export const EXP_BARS = 1200; // about 13 trading days of 15-minute candles
const YEAR = 365 * 864e5;
const RECORDS_TTL_MS = 6 * 36e5;
/** Live trend history: the replay reads 3000 daily and 10000 4-hour bars; EMA200 needs about five times its length to settle. */
export const LIVE_D1_BARS = 1000;
export const LIVE_H4_BARS = 2000;

type Records = { historyFrom: Date | null; rows: { all: SetupHistory; recent: SetupHistory }[]; exp: { all: SetupHistory; recent: SetupHistory }[] };
let records: { at: number; value: Promise<Records> } | null = null;
export const clearSetupCache = () => { records = null; inputsMemo = null; orderMemo = null; };

/**
 * Replaying three years of candles is slow and changes little from hour to hour, so it is kept; the replay itself is
 * kept while it runs, so callers arriving meanwhile share it. A failed one is not kept: the next caller tries again.
 */
function getRecords(now: Date): Promise<Records> {
  if (records && Date.now() - records.at < RECORDS_TTL_MS) return records.value;
  const mine = { at: Date.now(), value: replayRecords(now) };
  records = mine;
  mine.value.catch(() => { if (records === mine) records = null; });
  return mine.value;
}

async function replayRecords(now: Date): Promise<Records> {
  const data = await loadBacktestData();
  const prepared = ideaContext(data);
  const since = now.getTime() - YEAR;
  const scores = { daily: prepared.ctx.daily, h4: prepared.ctx.h4, atrD: prepared.ctx.atrD };
  const skips = skipsOf(data.m15, scores, data.news, now);
  const rows = SESSION_IDEAS.map((idea) => {
    // the core's record without the signals the quality filter turns down
    const kept = { ...idea, build: (c: Parameters<typeof idea.build>[0]) => idea.build(c).map((o, i) => (o && skips["core-sessions"].has(skipKey(idea.name, c.m15[i].time.getTime() + M15)) ? null : o)) };
    const trades = data.m15.length ? ideaTrades(prepared, kept, RECORD_BALANCE) : [];
    return { all: historyOf(trades), recent: historyOf(trades.filter((t) => t.openedAt.getTime() >= since)) };
  });
  const exp = EXP_RULES.map((rule) => {
    const trades = prepared.ready < 0 ? [] : expTrades(rule, data.m15, scores, data.news, Infinity, skips[rule.id as QualityMethod]).filter((x) => x.end && x.i >= prepared.ready).map((x) => ({ r: x.end!.r, at: x.at.getTime() }));
    return { all: historyOf(trades), recent: historyOf(trades.filter((t) => t.at >= since)) };
  });
  return { historyFrom: prepared.ready >= 0 ? data.m15[prepared.ready].time : null, rows, exp };
}

/**
 * How long an entry stays valid after the 15-minute bar that made it closed: one rule for Telegram and the robot.
 * A signal older than this is recorded but not sent, and the robot is not handed it. The scheduler reads prices at
 * about one minute past each quarter hour, so a normal signal is one to two minutes old; 30 minutes allows one
 * missed run. The robot also refuses an order once price has run SLIP_R_MAX of the risk past the entry.
 */
export const ENTRY_FRESH_MS = 30 * 6e4;
export const SLIP_R_MAX = 0.3;

/**
 * A live setup as the robot's order. `id` is unique per rule and bar (rule index × 1e10 + the bar's close in unix
 * seconds); `legacyId` is the bar's close alone, the id robots before v3.70 remember. `entry`, `sl`, `tp` are the
 * setup's own prices; `risk` (= |entry − sl|) and `rr` are kept for robots that only take distances.
 */
export type AsianOrder = { id: number; legacyId: number; rule: SessionId | ExpId; dir: 1 | -1; risk: number; rr: number; ageSec: number; exitAt?: number; entry: number; sl: number; tp: number; size: number };
let orderMemo: { at: number; orders: Promise<AsianOrder[]> } | null = null;
/** The rule part of an order id: the core rules first (their ids as before), then the experimental ones. */
const ORDER_RULES: readonly string[] = [...SESSION_IDS, ...EXP_IDS];
const ORDER_TTL_MS = 20_000; // robots sync every second; the reading changes once per 15-minute candle
export const ORDER_ID_RULE_STEP = 1e10;

export function asianOrderOf(s: Pick<Setup, "status" | "side" | "entry" | "stop" | "target" | "at" | "size"> & { window?: SetupNow["window"]; id?: SessionId | ExpId }, now: Date): AsianOrder | null {
  if (s.status !== "ACTIVE" || !s.side || s.entry === null || s.stop === null || s.target === null || !s.at) return null;
  const risk = Math.round(Math.abs(s.entry - s.stop) * 100) / 100;
  if (!(risk > 0)) return null;
  const rr = Math.round((Math.abs(s.target - s.entry) / Math.abs(s.entry - s.stop)) * 100) / 100;
  const rule = s.id ?? "asian-breakout";
  const index = Math.max(0, ORDER_RULES.indexOf(rule));
  const barSec = Math.round(s.at.getTime() / 1000);
  return {
    id: index * ORDER_ID_RULE_STEP + barSec, legacyId: barSec, rule, dir: s.side === "BUY" ? 1 : -1, risk, rr,
    ageSec: Math.max(0, Math.round((now.getTime() - s.at.getTime()) / 1000)), exitAt: s.window ? Math.round(s.window.exitAt.getTime() / 1000) : undefined,
    entry: Math.round(s.entry * 100) / 100, sl: Math.round(s.stop * 100) / 100, tp: Math.round(s.target * 100) / 100, size: s.size ?? 1,
  };
}

/**
 * Every live setup the robot may take now (each session's rule its own order), newest first; none older than
 * ENTRY_FRESH_MS. Every robot asks every second or two: they share one reading (kept while it runs, too).
 * Core rules only: the demo bots and anything else that is not filtered per member.
 */
export async function getAsianOrders(now: Date): Promise<AsianOrder[]> {
  return (await getMethodOrders(now)).filter((o) => !isExpId(o.rule));
}

/** getAsianOrders plus the experimental methods' live setups (size EXP_SIZE); the caller filters them per member. */
export async function getMethodOrders(now: Date): Promise<AsianOrder[]> {
  let memo = orderMemo;
  if (!memo || now.getTime() - memo.at > ORDER_TTL_MS) {
    const mine = {
      at: now.getTime(),
      orders: getSetupsCached(now).then((view) => [...view.setups, ...(view.exp ?? [])].filter((x) => x.status === "ACTIVE" && x.at).sort((a, b) => b.at!.getTime() - a.at!.getTime())
        .map((x) => asianOrderOf(x, now)).filter((o): o is AsianOrder => o !== null)),
    };
    memo = orderMemo = mine;
    mine.orders.catch(() => { if (orderMemo === mine) orderMemo = null; });
  }
  return (await memo.orders)
    .map((o) => ({ ...o, ageSec: Math.max(0, Math.round(now.getTime() / 1000 - o.legacyId)) }))
    .filter((o) => o.ageSec * 1000 <= ENTRY_FRESH_MS);
}

const ub8 = (h: number) => hourUtc((h + 8) % 24);
/** A rule's name and its whole text, on the viewer's clock. */
export function describe(rule: SessionRule, v: Viewer = MN_VIEWER): { name: string; rule: string } {
  const { t, ub, zone } = v;
  const at = (h: number) => ub(ub8(h));
  const name = rule.id === "asian-breakout" ? t("Азийн хүрээний breakout", "Asian range breakout")
    : rule.id === "ny-open-breakout" ? t(`Нью-Йоркийн нээлтийн breakout (${at(rule.rangeFrom)})`, `New York opening breakout (${at(rule.rangeFrom)})`)
    : t(`Нью-Йоркийн хоёр дахь цагийн breakout (${at(rule.rangeFrom)})`, `New York second-hour breakout (${at(rule.rangeFrom)})`);
  const hold = rule.exit === "same20" ? t(`${ub("04:00")} гэхэд хаана`, `closed by ${ub("04:00")}`) : t(`маргааш ${ub("15:00")} хүртэл барина (баасан гарагт ${ub("04:00")})`, `held until ${ub("15:00")} the next day (${ub("04:00")} on a Friday)`);
  return {
    name,
    rule: t(
      `${at(rule.rangeFrom)}–${at(rule.rangeTo)} (${zone}) цагийн хамгийн өндөр, нам үнэ хүрээг тогтооно. Өдөр, 4 цагийн trend нэг чиглэлд байвал ${at(rule.rangeTo)}–${at(rule.entryTo)} цагт хүрээнээс тэр чиглэлд гарсан эхний 15 минутын хаалтаар орно. Чухал мэдээний өмнөх 30, дараах 60 минутад орохгүй. Хүрээ өдрийн ATR-тай харьцуулахад хэт нарийн бол тэр өдөр орохгүй. Stop хүрээний дунд, target stop-оос ${rule.rr} дахин хол, аль нь ч хүрээгүй бол ${hold}. Өдөрт нэг арилжаа.`,
      `The highest and lowest price between ${at(rule.rangeFrom)} and ${at(rule.rangeTo)} (${zone}) set the range. When the daily and 4-hour trends point the same way, the first 15-minute close outside the range in that direction between ${at(rule.rangeTo)} and ${at(rule.entryTo)} is the entry. No entry from 30 minutes before to 60 minutes after an important release. If the range is too narrow against the daily ATR, the day is passed. The stop is the middle of the range, the target is ${rule.rr} times as far as the stop; if neither is hit the trade is ${hold}. One trade a day.`),
  };
}


/** What a reading needs that does not depend on the viewer or the clock: the stored candles, trend scores, releases, records. */
type SetupInputs = {
  rec: Records; bars: Candle[]; scores: AsianScores; news: Date[];
  /** The 🧪 methods read further back: last week's range and the last seven days need about two weeks of bars. */
  expBars: Candle[]; expScores: AsianScores;
  /** The signals the quality filter turns down, per method it is on (setup/quality.ts), read on QUALITY_BARS of history. */
  skips: Record<QualityMethod, Set<string>>;
  candles: Candle[]; lastCandleAt: Date | null; trend: { daily: number | null; h4: number | null };
};

async function loadInputs(now: Date): Promise<SetupInputs> {
  const [rec, m15, h4, d1, events] = await Promise.all([
    getRecords(now),
    loadCandles(SYMBOL, "15min", QUALITY_BARS),
    // Enough history for the trend scores' EMA200 to settle as it does in the replay (which reads every stored bar).
    loadCandles(SYMBOL, "4h", LIVE_H4_BARS),
    loadCandles(SYMBOL, "1day", LIVE_D1_BARS),
    db.select({ time: schema.economicEvents.time }).from(schema.economicEvents).where(eq(schema.economicEvents.impact, "HIGH")),
  ]);
  const news = events.map((e) => e.time);
  // A bar still forming decides nothing, and neither does a stored copy of a bar fetched before it closed (finalCandles).
  const closed = finalCandles(m15, "15min", now);
  const { ctx } = ideaContext({ m15: closed, h4: finalCandles(h4, "4h", now), d1: finalCandles(d1, "1day", now), news });
  return {
    rec, news, skips: skipsOf(closed, { daily: ctx.daily, h4: ctx.h4, atrD: ctx.atrD }, news, now),
    scores: { daily: ctx.daily.slice(-200), h4: ctx.h4.slice(-200), atrD: ctx.atrD.slice(-200) },
    bars: closed.slice(-200),
    expScores: { daily: ctx.daily.slice(-EXP_BARS), h4: ctx.h4.slice(-EXP_BARS), atrD: ctx.atrD.slice(-EXP_BARS) },
    expBars: closed.slice(-EXP_BARS),
    candles: m15.slice(-CHART_BARS),
    lastCandleAt: m15.at(-1)?.time ?? null,
    trend: { daily: ctx.daily.at(-1) ?? null, h4: ctx.h4.at(-1) ?? null },
  };
}

const skipsOf = (m15: Candle[], s: AsianScores, news: Date[], now: Date) =>
  Object.fromEntries(QUALITY_ON.map((id) => [id, qualitySkips(id, m15, s, news, now.getTime())])) as Record<QualityMethod, Set<string>>;

/** The setups on the viewer's clock and language, read at `now` from inputs loaded once. Cheap: 200 bars per rule. */
function present(inp: SetupInputs, now: Date, v: Viewer): SetupsView {
  const { bars, scores, news, rec } = inp;
  const yesterday = new Date(now.getTime() - 864e5).toISOString().slice(0, 10);
  const read = (rule: SessionRule) => {
    // A rule that holds overnight may still have yesterday's trade open before today's range: show that one while it is.
    const held = rule.exit === "next07" && now.getUTCHours() < 7 ? rangeSetup(rule, bars, scores, news, now, v, yesterday) : null;
    const s = held?.status === "ACTIVE" ? held : rangeSetup(rule, bars, scores, news, now, v);
    // A breakout the quality filter turned down is no trade: not sent, not handed to the robot.
    return s.at && inp.skips["core-sessions"].has(skipKey(rule.id, s.at.getTime()))
      ? off(v.t("Чанарын шүүлтүүр алгассан", "Skipped by the quality filter"), v.t("Энэ breakout-ыг чанарын шүүлтүүр хожих магадлал багатай гэж үнэлсэн тул авсангүй. Дараагийн хүрээг хүлээнэ.", "The quality filter rated this breakout unlikely to win, so it was not taken. Waiting for the next range."), { band: s.band, checks: [...s.checks, { label: v.t("Чанарын шүүлтүүр", "Quality filter"), ok: false }], window: s.window })
      : s;
  };
  return {
    setups: SESSION_RULES.map((rule, i) => ({ ...read(rule), id: rule.id, ...describe(rule, v), history: rec.rows[i].all, recent: rec.rows[i].recent })),
    candles: inp.candles,
    lastCandleAt: inp.lastCandleAt,
    historyFrom: rec.historyFrom,
    trend: inp.trend,
    exp: EXP_RULES.map((rule, i) => ({ ...expSetup(rule, inp.expBars, inp.expScores, news, now, v, inp.skips[rule.id as QualityMethod]), id: rule.id, name: rule.name(v), rule: rule.entry(v), history: rec.exp[i].all, recent: rec.exp[i].recent })),
  };
}

/** The setup read against the latest stored candles (closed bars only), each with its rule's replayed record. Always fresh. */
export async function getSetups(now: Date, v: Viewer = MN_VIEWER): Promise<SetupsView> {
  return present(await loadInputs(now), now, v);
}

/**
 * getSetups for pages (Setup, Today), with the heavy part kept per bar. Loading ~3700 candles and scoring the trends
 * can only give a new answer when a new 15-minute bar is stored (the newest stored bar is the one still forming, so
 * a newer one is what makes the bar before it final), so the inputs are keyed by the newest stored 15-minute candle
 * (one indexed lookup): a new bar recomputes at once. They are also refreshed after SETUPS_TTL_MS so a release added to
 * the calendar or a rewritten forming bar is never older than that. The viewer's language, time zone and the clock
 * (entry windows, market hours) are applied on every call from the kept inputs, so viewers share one computation and
 * concurrent callers share one load. The signal pipeline, the robot and Telegram use it too.
 */
export const SETUPS_TTL_MS = process.env.NODE_ENV === "test" ? 0 : 60_000;
let inputsMemo: { key: string; at: number; inputs: Promise<SetupInputs> } | null = null;

async function latestBarKey(): Promise<string> {
  const [row] = await db.select({ at: max(schema.candles.time) }).from(schema.candles)
    .where(and(eq(schema.candles.symbol, SYMBOL), eq(schema.candles.timeframe, "15min")));
  return row?.at ? new Date(row.at).toISOString() : "";
}

export async function getSetupsCached(now: Date, v: Viewer = MN_VIEWER, ttlMs = SETUPS_TTL_MS): Promise<SetupsView> {
  const key = await latestBarKey();
  const t = now.getTime();
  let entry = inputsMemo;
  if (!(entry && entry.key === key && t - entry.at < ttlMs && t >= entry.at)) {
    entry = { key, at: t, inputs: loadInputs(now) };
    const mine = entry;
    inputsMemo = mine;
    // a failed load is not kept: the next request tries again
    mine.inputs.catch(() => { if (inputsMemo === mine) inputsMemo = null; });
  }
  return present(await entry.inputs, now, v);
}
