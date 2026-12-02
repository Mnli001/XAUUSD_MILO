import { type Candle, rsi } from "../analysis/indicators";
import { DEFAULT_PARAMS, inNewsWindow } from "../bot/strategy";
import { MN_VIEWER, type Viewer } from "../viewer";
import { type AsianScores, type SetupNow, STALE_FEED_MS, marketClosed, off, scoreAt } from "./setups";
import { hourUtc } from "./sessionRules";

/**
 * 🧪 Experimental methods a member may add to the core session breakouts (sessionRules.ts) for more signals a day. Each
 * reads the same inputs as the core rules (closed 15-minute bars, the daily / 4-hour trend scores and daily ATR aligned
 * to them, the HIGH-impact release times) and gives the same shape (a SetupNow with side, entry, stop, target).
 * Picked on the broker's 2019 → history from scripts/daytrade-research.ts (ORB, RSI pullback) and
 * scripts/smc-ict-research.ts (SMC zone, "react" entry); none passed those scripts' strict bar, so they trade at
 * EXP_SIZE and retire themselves on a poor live record (lib/methods.ts). The encoded rules are replayed by
 * scripts/exp-methods-check.ts (EXP_BACKTEST). Unlike the research, they also skip news windows, as the core does.
 */
export type ExpId = "exp-ny-orb" | "exp-smc-ob" | "exp-rsi-pullback";
export const EXP_SIZE = 0.5;
const M15 = 15 * 6e4, H = 36e5, EXIT_UTC = 20;
const MIN_RISK = 0.2, MIN_RISK_ATR = 0.05; // $ and share of the daily ATR: a narrower stop is noise (as the research)

type Score = number | null;
/** A decision on bar i's close: the side (1 BUY, −1 SELL), the stop price and the target in R. */
export type ExpSignal = { i: number; side: 1 | -1; stop: number; rr: number };
export type ExpRule = {
  id: ExpId;
  from: number; to: number; // UTC hours the signal bar may close in (from inclusive)
  exit: "same20"; // flat at 20:00 UTC the same day (as sessionRules ruleExitAt)
  signals: (m15: Candle[], s: AsianScores) => ExpSignal[];
  name: (v: Viewer) => string;
  entry: (v: Viewer) => string; // the entry in one plain line
};

const hourOf = (b: Candle) => b.time.getUTCHours() + b.time.getUTCMinutes() / 60;
const dayOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const sgn = (x: Score) => (x === null ? 0 : Math.sign(x));
const at = (v: Viewer, h: number) => v.ub(hourUtc((h + 8) % 24)); // a UTC hour on the viewer's clock

/** New York 13:30–14:00 UTC range; the first close beyond it 14:00–17:00 UTC in the 4-hour trend's direction; stop the far edge, 1.5R. */
function orbSignals(m15: Candle[], s: AsianScores): ExpSignal[] {
  const out: ExpSignal[] = [];
  let day = "", hi = -Infinity, lo = Infinity, n = 0, done = false;
  m15.forEach((b, i) => {
    const k = dayOf(b.time.getTime());
    if (k !== day) { day = k; hi = -Infinity; lo = Infinity; n = 0; done = false; }
    const h = hourOf(b);
    if (h >= 13.5 && h < 14) { hi = Math.max(hi, b.high); lo = Math.min(lo, b.low); n++; return; }
    if (done || h < 14 || h >= 17 || n !== 2) return;
    const side = b.close > hi ? 1 : b.close < lo ? -1 : 0;
    if (!side || sgn(scoreAt(s.h4, i)) !== side) return;
    done = true; // the first trend-side close decides the session
    out.push({ i, side, stop: side > 0 ? lo : hi, rr: 1.5 });
  });
  return out;
}

/** Strong 4-hour trend (|score| ≥ 35): 15-minute RSI(14) back above 40 (below 60 short); stop 0.2 daily ATR, 2R. */
function rsiSignals(m15: Candle[], s: AsianScores): ExpSignal[] {
  const r = rsi(m15.map((c) => c.close)), out: ExpSignal[] = [];
  for (let i = 1; i < m15.length; i++) {
    const f = scoreAt(s.h4, i), atr = scoreAt(s.atrD, i);
    if (f === null || Math.abs(f) < 35 || atr === null || !Number.isFinite(atr)) continue;
    const side = f > 0 && r[i - 1] < 40 && r[i] >= 40 ? 1 : f < 0 && r[i - 1] > 60 && r[i] <= 60 ? -1 : 0;
    if (side) out.push({ i, side, stop: m15[i].close - side * 0.2 * atr, rr: 2 });
  }
  return out;
}

type Bar = { o: number; h: number; l: number; c: number };
const SMC_K = 3;
/**
 * SMC sweep → market-structure shift → order block / FVG retest, written for longs on prices flipped for shorts (as
 * scripts/smc-ict-research.ts smcZones): a confirmed swing low (k = 3) taken and reclaimed within 2 bars, a close above
 * the swing high before it within 12 bars, the nearest FVG (else the last down candle) as the zone; the first bar that
 * dips into the zone and closes back above it as an up candle, within 16 bars, in the 4-hour trend's direction is the
 * entry. Stop below the sweep low less 0.02 daily ATR, 3R.
 */
function smcSignals(m15: Candle[], s: AsianScores): ExpSignal[] {
  const out: ExpSignal[] = [], k = SMC_K, n = m15.length;
  for (const sd of [1, -1] as const) {
    const b: Bar[] = m15.map((x) => (sd > 0 ? { o: x.open, h: x.high, l: x.low, c: x.close } : { o: -x.open, h: -x.low, l: -x.high, c: -x.close }));
    const L = new Array<boolean>(n).fill(false), Hh = new Array<boolean>(n).fill(false);
    for (let i = k; i < n - k; i++) {
      let l = true, h = true;
      for (let j = 1; j <= k; j++) { if (!(b[i].l < b[i - j].l && b[i].l <= b[i + j].l)) l = false; if (!(b[i].h > b[i - j].h && b[i].h >= b[i + j].h)) h = false; }
      L[i] = l; Hh[i] = h;
    }
    for (let s0 = k + 2; s0 < n; s0++) {
      let lv = -1;
      for (let i = s0 - k - 1; i >= Math.max(k, s0 - 96); i--) { if (!L[i]) continue; if (b[s0].l < b[i].l && b[s0 - 1].l >= b[i].l) lv = i; break; }
      if (lv < 0) continue;
      const level = b[lv].l;
      let reclaim = -1, low = b[s0].l;
      for (let r = s0; r <= Math.min(n - 1, s0 + 2); r++) { low = Math.min(low, b[r].l); if (b[r].c > level) { reclaim = r; break; } }
      if (reclaim < 0) continue;
      let ref = -1;
      for (let i = s0 - k - 1; i >= Math.max(k, lv - 96); i--) if (Hh[i]) { ref = i; break; }
      if (ref < 0 || b[ref].h <= level) continue;
      let shift = -1;
      for (let m = reclaim; m <= Math.min(n - 1, s0 + 12); m++) { low = Math.min(low, b[m].l); if (b[m].c > b[ref].h) { shift = m; break; } }
      if (shift < 0) continue;
      let top = NaN, bot = NaN;
      for (let i = shift; i >= s0 + 2; i--) if (b[i].l > b[i - 2].h) { top = b[i].l; bot = b[i - 2].h; break; }
      if (!Number.isFinite(top)) for (let i = shift - 1; i >= s0 - 1; i--) if (b[i].c < b[i].o) { top = b[i].o; bot = b[i].l; break; }
      if (top > bot) {
        const atr = scoreAt(s.atrD, shift) ?? NaN;
        for (let x = shift + 1; x <= Math.min(n - 1, shift + 16); x++) {
          if (b[x].l < low) break;
          if (b[x].l > top) continue;
          if (b[x].c > top && b[x].c > b[x].o) { if (sgn(scoreAt(s.h4, x)) === sd) out.push({ i: x, side: sd, stop: sd * (low - 0.02 * atr), rr: 3 }); break; }
        }
      }
      s0 = shift;
    }
  }
  return out.sort((a, b) => a.i - b.i);
}

export const EXP_RULES: readonly ExpRule[] = [
  {
    id: "exp-ny-orb", from: 14, to: 17, exit: "same20", signals: orbSignals,
    name: (v) => v.t("Нью-Йоркийн 30 минутын нээлтийн breakout", "New York 30-minute opening-range breakout"),
    entry: (v) => v.t(`${at(v, 13.5)}–${at(v, 14)} (${v.zone}) цагийн хүрээнээс 4 цагийн trend-ийн чиглэлд гарсан эхний 15 минутын хаалтаар орно. Stop хүрээний нөгөө талд, target 1.5R.`, `The first 15-minute close outside the ${at(v, 13.5)}–${at(v, 14)} (${v.zone}) range in the 4-hour trend's direction. Stop at the far side of the range, target 1.5R.`),
  },
  {
    id: "exp-smc-ob", from: 7, to: 18, exit: "same20", signals: smcSignals,
    name: (v) => v.t("SMC order block (4 цагийн trend, 3R)", "SMC order block (4-hour trend, 3R)"),
    entry: (v) => v.t("Үнэ сүүлийн swing-ийг цохиж (sweep) буцаад бүтцээ эвдэхэд үүссэн order block-т эргэн ирж, түүнээс trend-ийн чиглэлд хаагдвал орно. Stop sweep-ийн цаана, target 3R.", "Price sweeps the last swing, breaks structure the other way, comes back to the order block it left and closes out of it with the 4-hour trend. Stop beyond the sweep, target 3R."),
  },
  {
    id: "exp-rsi-pullback", from: 7, to: 18, exit: "same20", signals: rsiSignals,
    name: (v) => v.t("Trend доторх RSI 40/60 pullback", "RSI 40/60 pullback in trend"),
    entry: (v) => v.t("4 цагийн trend хүчтэй үед 15 минутын RSI 40-өөс доош орж буцаж гарвал авна (уналтын trend-д 60-аас эсрэгээр). Stop өдрийн ATR-ийн 0.2, target 2R.", "In a strong 4-hour trend, buy when the 15-minute RSI dips below 40 and climbs back over it (sell below 60 in a downtrend). Stop 0.2 of the daily ATR, target 2R."),
  },
];
export const EXP_IDS: readonly ExpId[] = EXP_RULES.map((r) => r.id);
export const expRuleOf = (id: string): ExpRule | undefined => EXP_RULES.find((r) => r.id === id);
export const isExpId = (id: string): id is ExpId => (EXP_IDS as readonly string[]).includes(id);

export type ExpEnd = { kind: "WIN" | "LOSS" | "TIME"; r: number; at: Date };
export type ExpTrade = { i: number; side: 1 | -1; entry: number; stop: number; target: number; rr: number; at: Date; exitAt: Date; end: ExpEnd | null };

/**
 * Every entry the rule takes on these bars: inside its hours and before 20:00 UTC, outside news windows, a stop of at
 * least $0.20 and 0.05 daily ATR, one open at a time. Each is walked as signalOutcome judges a signal: entry at the
 * signal bar's close, the first bar touching the stop (checked first) or the target decides, else closed at 20:00 UTC
 * at the last bar's close (once a later bar exists or `now` has passed it). `end` is null while it is still open.
 */
export function expTrades(rule: ExpRule, m15: Candle[], s: AsianScores, news: Date[], now = Infinity): ExpTrade[] {
  const out: ExpTrade[] = [];
  let busy = -Infinity;
  for (const c of rule.signals(m15, s)) {
    const b = m15[c.i], h = hourOf(b), t = b.time.getTime() + M15;
    if (h < rule.from || h >= rule.to || t < busy) continue;
    const exitAt = Date.parse(`${dayOf(b.time.getTime())}T00:00:00Z`) + EXIT_UTC * H;
    if (t >= exitAt || inNewsWindow(new Date(t), news, DEFAULT_PARAMS)) continue;
    const entry = b.close, risk = c.side * (entry - c.stop), atr = scoreAt(s.atrD, c.i) ?? NaN;
    if (!(risk > MIN_RISK) || !(risk >= MIN_RISK_ATR * atr)) continue;
    const target = entry + c.side * c.rr * risk;
    let end: ExpEnd | null = null, last: Candle | null = null, past = now >= exitAt;
    for (let j = c.i + 1; j < m15.length; j++) {
      const x = m15[j];
      if (x.time.getTime() >= exitAt) { past = true; break; }
      if (c.side > 0 ? x.low <= c.stop : x.high >= c.stop) { end = { kind: "LOSS", r: -1, at: new Date(x.time.getTime() + M15) }; break; }
      if (c.side > 0 ? x.high >= target : x.low <= target) { end = { kind: "WIN", r: c.rr, at: new Date(x.time.getTime() + M15) }; break; }
      last = x;
    }
    if (!end && past) {
      const close = (last ?? b).close;
      end = { kind: "TIME", r: Math.round(((c.side * (close - entry)) / risk) * 100) / 100, at: new Date((last ?? b).time.getTime() + M15) };
    }
    out.push({ i: c.i, side: c.side, entry, stop: c.stop, target, rr: c.rr, at: new Date(t), exitAt: new Date(exitAt), end });
    busy = end ? end.at.getTime() : Infinity;
  }
  return out;
}

/** The rule read now, like rangeSetup: live (ACTIVE, half size), waiting in its hours (WATCH), before them (FORMING), or off. */
export function expSetup(rule: ExpRule, m15: Candle[], s: AsianScores, news: Date[], now: Date, v: Viewer = MN_VIEWER): SetupNow {
  const { t, zone } = v;
  const hours = `${at(v, rule.from)}–${at(v, rule.to)} (${zone})`;
  if (marketClosed(now)) return off(t("Зах хаалттай", "Market closed"), t(`Алтны зах даваа гарагийн өглөө нээгдэнэ. Энэ арга ${hours} цагт дохио өгнө.`, `The gold market reopens after the weekend. This method signals between ${hours}.`));
  const newest = m15.at(-1);
  if (!newest || now.getTime() - (newest.time.getTime() + M15) > STALE_FEED_MS) return off(t("Үнийн дата хоцорч байна", "Price data is behind"), t("Шинэ үнэ ирэх хүртэл энэ аргыг уншихгүй.", "This method is not read until fresh prices arrive."), { stale: true });
  const today = now.toISOString().slice(0, 10), hour = (now.getTime() - Date.parse(`${today}T00:00:00Z`)) / H;
  const exitAt = new Date(Date.parse(`${today}T00:00:00Z`) + EXIT_UTC * H);
  const window = { rangeFrom: rule.from, rangeTo: rule.from, entryTo: rule.to, exitAt };
  const trend = sgn(scoreAt(s.h4, m15.length - 1));
  const trendCheck = { label: t(`4 цагийн trend: ${trend > 0 ? "дээш" : trend < 0 ? "доош" : "тодорхойгүй"}`, `4-hour trend: ${trend > 0 ? "up" : trend < 0 ? "down" : "unclear"}`), ok: trend !== 0 };
  const last = expTrades(rule, m15, s, news, now.getTime()).filter((x) => dayOf(x.at.getTime()) === today).at(-1);
  if (last) {
    const side = last.side > 0 ? "BUY" : "SELL";
    const levels: Partial<SetupNow> = { side: last.side > 0 ? "BUY" : "SELL", entry: last.entry, stop: last.stop, target: last.target, at: last.at, size: EXP_SIZE, band: null, window, checks: [trendCheck, { label: t("Орох нөхцөл биелсэн", "Entry condition met"), ok: true }] };
    if (!last.end) return {
      ...off("", ""), ...levels, status: "ACTIVE",
      headline: t(`${side}: ${rule.name(v)}`, `${side}: ${rule.name(v)}`),
      detail: t(`Stop ${last.stop.toFixed(2)}, target ${last.target.toFixed(2)} (${last.rr}R). Хүрээгүй бол ${v.time(exitAt)} (${zone})-д хаана. Хэмжээ ердийнхийн ×${EXP_SIZE}.`, `Stop ${last.stop.toFixed(2)}, target ${last.target.toFixed(2)} (${last.rr}R). Closed at ${v.time(exitAt)} (${zone}) if neither is hit. Size ×${EXP_SIZE} of usual.`),
    };
    const r = `${last.end.r > 0 ? "+" : ""}${last.end.r.toFixed(2)}R`;
    return { ...off(t(`${side} хаагдсан (${r})`, `${side} closed (${r})`), hour < rule.to ? t(`${at(v, rule.to)} (${zone}) хүртэл дахин дохио гарч болно.`, `It may signal again until ${at(v, rule.to)} (${zone}).`) : t("Дараагийн дохио маргааш.", "The next signal comes tomorrow.")), ...levels, result: last.end.r };
  }
  if (hour < rule.from) return { ...off(t(`Дохионы цаг ${at(v, rule.from)} (${zone})-д эхэлнэ`, `Signals start at ${at(v, rule.from)} (${zone})`), rule.entry(v), { checks: [trendCheck], window }), status: "FORMING" };
  if (hour >= rule.to) return off(t("Өнөөдөр дохио гараагүй", "No signal today"), t(`Дохионы цаг ${hours} дууссан.`, `The signal hours ${hours} are over.`), { checks: [trendCheck], window });
  return { ...off(t("Орох нөхцөлийг хүлээж байна", "Waiting for the entry"), rule.entry(v), { checks: [trendCheck], window }), status: "WATCH" };
}
