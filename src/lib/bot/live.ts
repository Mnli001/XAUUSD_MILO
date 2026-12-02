import { createHash, randomBytes } from "node:crypto";
import { mnT, type Locale, type T } from "../i18n";
import { z } from "zod";

/**
 * What the owner sets on the web. Lot size is theirs to choose; there is no daily limit.
 * How long a run lasts is not a setting: the robot works that out itself from volatility.
 */
export type BotMode = "SCALPER" | "BASKET" | "ASIAN" | "READING" | "DAY";
/** The Asian range breakout: the rule decides entry, stop, target and exit; the owner only sets the lot. */
export type RuleConfig = { lots: number };
/** The basket tool: open `count` trades at once, close them all together at a total profit or a total loss. */
export type BasketConfig = { lots: number; count: number; profit: number; loss: number };
/**
 * The entry filter every tool must pass before the robot opens a trade. Each number set to 0 switches
 * that check off; `on: false` switches the whole filter off. The robot reports which check blocked it.
 */
export type GateConfig = {
  on: boolean;
  trend: boolean; // H1 and M15 EMA20/EMA50 must both point the entry's way
  sessionStartUb: number; // first Ulaanbaatar hour traded
  sessionEndUb: number; // first UB hour not traded (wraps past midnight); equal to the start = all day
  newsBeforeMin: number; // no new entry this long before a HIGH-impact release
  newsAfterMin: number; // …nor this long after it
  atrMin: number; // M15 ATR(14) in $ below which the market is too quiet
  atrMax: number; // …above which it is too wild
  maxSpreadPct: number; // the spread may be at most this % of the M15 ATR
  rsiMax: number; // no BUY with M15 RSI(14) above this, no SELL below 100 minus it
  maxExtAtr: number; // no entry when price is more than this many M15 ATRs past EMA20 in the entry's direction
  maxTradesDay: number; // entries a day (a basket counts once); the day starts 08:00 UB
  /** How a trade is sized: fixed lots (the tool's own field), a dollar amount risked per trade, or a share of the balance. */
  riskMode: RiskMode;
  riskValue: number; // USD: dollars per trade; PCT: % of balance; unused for LOTS
  protect: boolean; // move the stop to entry at +1R and trail from +1.5R (Scalper trades)
  siteStops: boolean; // stop and target from the site's reading (1-hour ATR) instead of the 1-minute ATR
  dayLean: number; // day trader: how many more methods must read its side than the other
  minAgree: number; // how many of the site's methods must read the entry's side (0 = not checked)
  dailyLossPct: number; // % of the day's starting balance: the robot closes its trades and stops entering
};
export type RiskMode = "LOTS" | "USD" | "PCT";
export const RISK_MODES: RiskMode[] = ["LOTS", "USD", "PCT"];
export const DEFAULT_GATE: GateConfig = {
  on: true, trend: true, sessionStartUb: 15, sessionEndUb: 1, newsBeforeMin: 30, newsAfterMin: 60,
  atrMin: 1.5, atrMax: 25, maxSpreadPct: 10, rsiMax: 70, maxExtAtr: 2, maxTradesDay: 6, dailyLossPct: 3, minAgree: 8, riskMode: "LOTS", riskValue: 0, siteStops: false, protect: false, dayLean: 2,
};

export type LiveConfig = {
  mode: BotMode; // which tool Start runs
  basket: BasketConfig;
  rule: RuleConfig;
  gate: GateConfig;
  lots: number;
  maxPositions: number; // how many positions the bot may hold at once
  slAtr: number; // stop distance in ATR(14, M1)
  tpAtr: number; // target distance in ATR(14, M1)
  profitTarget: number | null; // stop the run after this profit, USD
  maxLoss: number | null; // stop the run after this loss, USD
  allowReal: boolean; // trade on a real account as well as demo
};

export const DEFAULT_BASKET: BasketConfig = { lots: 0.01, count: 5, profit: 5, loss: 10 };
/**
 * A new bot runs the site's Setup signals (ASIAN) and sizes each trade at 1% of the balance. The entry filter's own
 * defaults stay in DEFAULT_GATE: the Setup signals send it switched off (see gateFields), the older tools still read it.
 */
// 0.75%: the largest risk whose Monte Carlo 95th-percentile drawdown stays well under 20% (docs/robustness-2026-12.md).
export const DEFAULT_RISK_PCT = 0.75;
export const DEFAULT_LIVE_CONFIG: LiveConfig = { mode: "ASIAN", basket: DEFAULT_BASKET, rule: { lots: 0.01 }, gate: { ...DEFAULT_GATE, riskMode: "PCT", riskValue: DEFAULT_RISK_PCT }, lots: 0.01, maxPositions: 3, slAtr: 1.5, tpAtr: 2, profitTarget: null, maxLoss: null, allowReal: false };

const blank = (v: unknown) => (v === "" || v === undefined || v === null ? null : v);
const allowReal = z.preprocess((v) => v === true || v === "on" || v === "1" || v === "true", z.boolean());
/** The Bot page's one settings form: how big each Setup-signal trade is, and whether a real account may trade. */
export const SIMPLE_RISK_PCT = { min: 0.1, max: 5 } as const;
export const SIMPLE_MAX_LOTS = 100;
const simpleSchema = (t: T) => z.discriminatedUnion("sizing", [
  z.object({
    sizing: z.literal("PCT"),
    pct: z.preprocess(blank, z.coerce.number({ message: t("Эрсдэлийн хувийг оруулна уу", "Enter the risk percent") }).finite()
      .min(SIMPLE_RISK_PCT.min, t(`Эрсдэл балансын ${SIMPLE_RISK_PCT.min}–${SIMPLE_RISK_PCT.max}% байна`, `Risk must be ${SIMPLE_RISK_PCT.min}–${SIMPLE_RISK_PCT.max}% of balance`))
      .max(SIMPLE_RISK_PCT.max, t(`Эрсдэл балансын ${SIMPLE_RISK_PCT.min}–${SIMPLE_RISK_PCT.max}% байна`, `Risk must be ${SIMPLE_RISK_PCT.min}–${SIMPLE_RISK_PCT.max}% of balance`))),
    allowReal,
  }),
  z.object({
    sizing: z.literal("LOTS"),
    lots: z.preprocess(blank, z.coerce.number({ message: t("Lot-ын хэмжээг оруулна уу", "Enter the lot size") }).finite()
      .min(0.01, t(`Lot 0.01–${SIMPLE_MAX_LOTS} байна`, `Lots must be 0.01–${SIMPLE_MAX_LOTS}`))
      .max(SIMPLE_MAX_LOTS, t(`Lot 0.01–${SIMPLE_MAX_LOTS} байна`, `Lots must be 0.01–${SIMPLE_MAX_LOTS}`))),
    allowReal,
  }),
], { error: () => t("Эрсдэлийн төрлөө сонгоно уу", "Choose how to size a trade") });

/**
 * The simple settings: always the Setup signals (ASIAN), sized by % of balance or by a fixed lot. Every other
 * setting (the older tools' fields, the filter's checks) is kept as it was, so an older robot keeps working.
 */
export function parseSimple(input: unknown, current: LiveConfig = DEFAULT_LIVE_CONFIG, t: T = mnT): { config?: LiveConfig; error?: string } {
  const r = simpleSchema(t).safeParse(input);
  if (!r.success) return { error: r.error.issues[0].message };
  const gate = { ...DEFAULT_GATE, ...current.gate };
  if (r.data.sizing === "PCT") return { config: { ...current, mode: "ASIAN", allowReal: r.data.allowReal, gate: { ...gate, riskMode: "PCT", riskValue: r.data.pct } } };
  return { config: { ...current, mode: "ASIAN", allowReal: r.data.allowReal, rule: { ...current.rule, lots: r.data.lots }, gate: { ...gate, riskMode: "LOTS", riskValue: 0 } } };
}

/** The robot's chart text is written in Mongolian and English only; every other reader gets English there. */
export type RobotLang = "mn" | "en";
export const robotLang = (locale: Locale): RobotLang => (locale === "mn" ? "mn" : "en");

export type AccountMode = "DEMO" | "REAL" | "CONTEST";
export type LiveState = { state: "RUNNING" | "STOPPED"; runId: string | null; closeAll: boolean; config: LiveConfig };
/** Flat on purpose: the terminal reads it with simple key lookups. 0 means "no limit". */
export type Command = {
  state: "RUNNING" | "STOPPED"; runId: string; closeAll: boolean; reason: string; mode: BotMode;
  lang: RobotLang; // the language the robot shows its chart text in (robot v2.40 and newer)
  lots: number; maxPositions: number; slAtr: number; tpAtr: number; profitTarget: number; maxLoss: number;
  // The entry filter (robot v2.80 and newer); 0 = that check is off.
  gateOn: boolean; gTrend: boolean; gSessionStart: number; gSessionEnd: number; gAtrMin: number; gAtrMax: number;
  gSpreadPct: number; gRsiMax: number; gExtAtr: number; gMaxTrades: number; gDailyLossPct: number;
  blackouts: string; // "from-to;…" no-entry windows; always "" now (only the retired tools used them)
  // The site's many-method reading (robot v2.90 and newer): the entry's side needs cMin methods; 0 = not checked.
  cMin: number; cBuy: number; cSell: number; cTotal: number;
  // Sizing and stops (robot v3.00 and newer). rMode 0 lots, 1 dollars per trade, 2 % of balance. sMode 1: stop = sStop × sAtr, target = stop × sRR.
  rMode: number; rVal: number; sMode: number; sAtr: number; sStop: number; sRR: number;
  protect: boolean; // robot v3.10 and newer
  // The day trader's or Asian tool's order (robot v3.40 / v3.50 and newer): dId 0 means "nothing now". dRisk is the stop distance in dollars.
  dId: number; dDir: number; dRisk: number; dRR: number; dAge: number;
  dExit: number; // the order's own time exit, UTC unix seconds (robot v3.60+); 0 = the robot's default
  /**
   * Every live session order (robot v3.70+, Asian tool only), "id,dir,entry,sl,tp,ageSec,exitAt" joined by ";".
   * id is unique per rule (see AsianOrder in lib/setup/build); entry, sl and tp are absolute prices. The first order
   * is also sent as dId…dExit (dId = its bar's close, as before) for older robots, which take one order at a time.
   */
  orders: string;
  oMaxAge: number; // seconds an order stays valid after its bar closed (ENTRY_FRESH_MS)
  oSlipR: number; // no entry once price has run this share of the risk past the entry toward the target
  jFrom?: number; // robot v3.90+: report closed trades after this time (UTC unix seconds) for the journal
} & Partial<PropFields>;

/** pOff: the robot keeps its day on the broker server's clock. */
export const PROP_OFF_SERVER = 9999;
/**
 * The member's prop-firm limits (lib/risk), robot v3.96+ (protocol 17; older robots ignore them). Absent from a
 * command when the server could not check: the robot keeps the last ones it had. Money in the account currency.
 * pDaily: the daily limit in $ (0 when it is pDailyPct of the day's start); pBase: the day's start is its 0 balance,
 * 1 equity, 2 the higher; pSize: the initial balance, pMax: the overall limit in $ below it; pOpen: open trades count
 * (equity) or not (balance); pBlock / pClose: % of a limit at which nothing new opens / everything is closed (when
 * pCloseAll) and the robot stops; pHour: the day's reset hour on the clock pOff minutes ahead of UTC (PROP_OFF_SERVER:
 * the broker server's clock).
 */
export type PropFields = {
  pOn: boolean; pDaily: number; pDailyPct: number; pBase: number; pSize: number; pMax: number; pOpen: boolean;
  pBlock: number; pClose: number; pHour: number; pOff: number; pCloseAll: boolean;
};

/** The first robot file that knows each tool. Older files would run it as the scalper. */
export const BASKET_ROBOT_VERSION = 2;
/** 12: the Asian tool takes the site's breakout instead of its own EMA trend. 13: any session's setup, with its own time exit (dExit). */
export const ASIAN_ROBOT_VERSION = 13;
/**
 * Robot v2.80 (protocol 6) is the first with the entry filter and the order-handling fixes. An older
 * file would trade without the filter the owner set here, so no tool runs on it.
 */
export const GATE_ROBOT_VERSION = 9;
/** The site plan's stop and reward, as the robot receives them (the same numbers the reasoning panel shows). */
export const SITE_STOP_ATR = 1.5;
export const SITE_RR = 2;
/** Robot v3.30 (protocol 10) is the first that can trade the reading itself. */
export const READING_ROBOT_VERSION = 10;
/** Robot v3.40 (protocol 11) is the first with the day trader. */
export const DAY_ROBOT_VERSION = 11;
export type DayOrderFields = { id: number; dir: number; risk: number; rr: number; ageSec: number; exitAt?: number };
/** A session setup's order with its own prices (lib/setup/build AsianOrder). */
export type SessionOrderFields = DayOrderFields & { legacyId: number; entry: number; sl: number; tp: number; size?: number };
/** Robot v3.80 (protocol 15) is the first that reads an order's 8th field, the size factor; experimental orders need it. */
export const SIZE_ROBOT_VERSION = 15;
/** The robot file the site serves (mt5/XauBot.mq5): its version number and the label people see. */
export const ROBOT_FILE_VERSION = 18;
export const ROBOT_FILE_LABEL = "3.97";
/** Robot v3.96 (protocol 17) is the first that enforces the prop firm limits itself: an account with prop limits needs it. */
export const PROP_ROBOT_VERSION = 17;
/** Order freshness and price-run limits, the same ones Telegram uses (see ENTRY_FRESH_MS in lib/setup/build). */
export const ORDER_MAX_AGE_SEC = 30 * 60;
export const ORDER_SLIP_R = 0.3;
export const minRobotVersion = (mode: BotMode) => Math.max(GATE_ROBOT_VERSION, mode === "DAY" ? DAY_ROBOT_VERSION : mode === "READING" ? READING_ROBOT_VERSION : mode === "ASIAN" ? ASIAN_ROBOT_VERSION : mode === "BASKET" ? BASKET_ROBOT_VERSION : 1);

/** The order list as the robot reads it: plain numbers, no nesting (the robot parses JSON by key lookups). */
export const ordersField = (orders: SessionOrderFields[]): string =>
  orders.map((o) => [o.id, o.dir, o.entry, o.sl, o.tp, Math.round(o.ageSec), o.exitAt ?? 0, o.size ?? 1].join(",")).join(";"); // 8th: size factor (robot v3.80+; older ones read 7)

/**
 * The filter as flat fields, for the robot files that read them. The Setup signals (the only tool left) trade exactly the
 * site's rules: every check goes out switched off (they were never part of the replayed rule) and the many-method
 * reading is not sent; only the sizing (rMode/rVal) is kept. The robot's own open-position cap still holds.
 */
function gateFields(g: GateConfig) {
  return {
    gateOn: false, gTrend: false, gSessionStart: g.sessionStartUb, gSessionEnd: g.sessionStartUb,
    gAtrMin: 0, gAtrMax: 0, gSpreadPct: 0, gRsiMax: 0, gExtAtr: 0, gMaxTrades: 0, gDailyLossPct: 0, blackouts: "",
    cMin: 0, cBuy: 0, cSell: 0, cTotal: 0,
    rMode: RISK_MODES.indexOf(g.riskMode ?? "LOTS"), rVal: g.riskMode && g.riskMode !== "LOTS" ? g.riskValue : 0,
    sMode: 0, sAtr: 0, sStop: SITE_STOP_ATR, sRR: SITE_RR, protect: false,
  };
}

/** The command for a Setup-signals bot (sync moves every bot onto them): every live session order, the newest also as the single order older robots read. */
export function commandFor(s: LiveState, account: { mode: AccountMode; prop?: boolean }, robotVersion?: number, lang: RobotLang = "mn", sessionOrders: SessionOrderFields[] = []): Command {
  const c = s.config;
  const gate = gateFields({ ...DEFAULT_GATE, ...c.gate });
  // maxPositions only drives the old Scalper/Basket tools. Session orders have their own cap in the robot:
  // one per session, at most 3 open (EntryBlockedWhy), the same 3 the backtests assume (scripts/export-equity-curves.ts).
  const tool = { runId: s.runId ?? "", lang, mode: c.mode, lots: c.rule.lots, maxPositions: 1, slAtr: c.slAtr, tpAtr: c.tpAtr, profitTarget: 0, maxLoss: 0 };
  const f = sessionOrders[0]; // dId = its bar's close, as before
  const order = f ? { dId: f.legacyId, dDir: f.dir, dRisk: f.risk, dRR: f.rr, dAge: f.ageSec, dExit: f.exitAt ?? 0 } : { dId: 0, dDir: 0, dRisk: 0, dRR: 2, dAge: 0, dExit: 0 };
  const orders = { orders: ordersField(sessionOrders), oMaxAge: ORDER_MAX_AGE_SEC, oSlipR: ORDER_SLIP_R };
  const base = { ...tool, ...gate, ...order, ...orders };
  if (s.state !== "RUNNING") return { ...base, state: "STOPPED", closeAll: s.closeAll, reason: "" };
  if (account.mode === "REAL" && !c.allowReal) return { ...base, state: "STOPPED", closeAll: false, reason: "REAL_NOT_ALLOWED" };
  if ((robotVersion ?? 1) < Math.max(minRobotVersion(c.mode), account.prop ? PROP_ROBOT_VERSION : 0)) return { ...base, state: "STOPPED", closeAll: false, reason: "OLD_ROBOT" };
  return { ...base, state: "RUNNING", closeAll: false, reason: "" };
}

export const newToken = () => randomBytes(24).toString("hex");
export const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");

/** A robot writes at most a few hundred characters of reason; anything far longer is not a robot's report. */
export const MAX_REASON_CHARS = 4000;
/** A full report (300 positions, 200 deals) is well under this; a larger body is refused before it is parsed. */
export const MAX_REPORT_CHARS = 256_000;
const side = z.enum(["BUY", "SELL"]);
const num = z.number().finite();
export const reportSchema = z.object({
  account: z.object({ login: z.string().min(1).max(40), server: z.string().max(80).optional(), mode: z.enum(["DEMO", "REAL", "CONTEST"]), balance: num, equity: num, currency: z.string().max(10).optional() }),
  symbol: z.string().max(40),
  bid: num,
  ask: num,
  signal: z.enum(["BUY", "SELL", "NONE"]),
  reason: z.string().max(MAX_REASON_CHARS).transform((s) => s.slice(0, 300)), // cut, not refused: a long reason must not cut the robot off (only an absurd one is refused)
  runPnl: num,
  positions: z.array(z.object({ ticket: z.string().max(40), side, lots: num, openPrice: num, sl: num, tp: num, profit: num })).max(300),
  deals: z.array(z.object({ ticket: z.string().max(40), side, lots: num, openPrice: num, closePrice: num, profit: num, closeTime: z.coerce.date(), position: z.string().max(40).optional() })).max(200),
  finished: z.string().max(40),
  plannedSeconds: num.optional(), // the run length the robot worked out; 0 until its first trade
  elapsedSeconds: num.optional(),
  version: num.optional(), // the robot file's version; absent from files older than the basket tool
  // The entry filter's verdict (robot v2.80 and newer): the check that blocks an entry now, "" = none.
  gateOn: z.boolean().optional(),
  block: z.string().max(20).optional(),
  blockDetail: z.string().max(MAX_REASON_CHARS).transform((s) => s.slice(0, 120)).optional(),
  tradesToday: num.optional(),
  dayPnl: num.optional(),
  dailyLossHit: z.boolean().optional(),
  // Robot v3.94 and newer: its own loss limits, kept on the computer whatever the web says. "" = none; LOSS_DAY = the
  // daily loss limit was hit (the robot closed its trades, no entries until the next broker day); LOSS_DD = the drawdown
  // limit from the peak equity was hit (no entries until reset on the robot); NETTING = a netting account, which the
  // robot refuses to trade. guardDetail holds the numbers. Older robots send neither; the code is also sent as block.
  guard: z.string().max(20).optional(),
  guardDetail: z.string().max(MAX_REASON_CHARS).transform((s) => s.slice(0, 120)).optional(),
  // Robot v3.96 and newer, with prop limits on: its trading day (start, UTC unix seconds) and that day's starting
  // balance and equity, which the server's check then uses. Its guard is then also PROP_BLOCK (nothing new opens),
  // PROP_DAY or PROP_MAX (closed and stopped on the daily / overall limit).
  pDay: num.optional(),
  pDayBal: num.optional(),
  pDayEq: num.optional(),
  // Robot v3.97 and newer, every report: 1 = it may trade (Algo Trading on in MT5 and for the robot, the account allows
  // expert and any trading, the symbol is not disabled), 0 = it may not. Older robots omit it (then only their reason says so).
  algo: z.number().int().min(0).max(1).optional(),
  // Robot v3.90 and newer: the account's closed trades after the command's jFrom, by hand or any robot, for the journal.
  journal: z.array(z.object({
    ticket: z.string().max(40), position: z.string().max(40).optional(), symbol: z.string().min(1).max(40), side,
    lots: num, openPrice: num, closePrice: num, openTime: z.coerce.date(), closeTime: z.coerce.date(), profit: num, magic: z.string().max(40),
  })).max(100).optional(),
});
export type Report = z.infer<typeof reportSchema>;

/**
 * A reply that tells the robot to stop and carries nothing else: no order, no reading, no news windows. Sent to a
 * robot whose owner has no access or whose account cannot be served; built before any signal work is done.
 */
export function stoppedCommand(reason: string, lang: RobotLang = "mn"): Command {
  return {
    state: "STOPPED", runId: "", closeAll: false, reason, mode: "SCALPER", lang,
    lots: 0, maxPositions: 1, slAtr: 0, tpAtr: 0, profitTarget: 0, maxLoss: 0,
    gateOn: false, gTrend: false, gSessionStart: 0, gSessionEnd: 0, gAtrMin: 0, gAtrMax: 0, gSpreadPct: 0, gRsiMax: 0, gExtAtr: 0, gMaxTrades: 0, gDailyLossPct: 0,
    blackouts: "", cMin: 0, cBuy: 0, cSell: 0, cTotal: 0, rMode: 0, rVal: 0, sMode: 0, sAtr: 0, sStop: SITE_STOP_ATR, sRR: SITE_RR, protect: false,
    dId: 0, dDir: 0, dRisk: 0, dRR: 2, dAge: 0, dExit: 0, orders: "", oMaxAge: ORDER_MAX_AGE_SEC, oSlipR: ORDER_SLIP_R,
  };
}
