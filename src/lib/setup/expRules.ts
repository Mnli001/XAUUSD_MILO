import { type Candle, ema, rsi } from "../analysis/indicators";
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
 * Every rule here is a 🧪 paper method: the quant lab (scripts/lab, docs/RESEARCH_RULES.md) found no proven edge in any
 * of them (`lab` carries its verdict), so it is sent to members as a marked paper signal and the robot trades it only
 * for a member who turned it on (/strategies). The rules after the first three are ported from the lab hypotheses
 * (scripts/lab/hypotheses/<id>.ts) with the parameters the lab chose in-sample; scripts/exp-methods-check.ts checks
 * that each port takes the lab's trades. A `reserve` rule is kept back until a stopped method frees its place
 * (lib/methods.ts reviewMethods). Order ids keep each rule's place in this list: add new rules at the end.
 */
export type ExpId = "exp-ny-orb" | "exp-smc-ob" | "exp-rsi-pullback"
  | "late-trend-drift" | "monday-gap-fill" | "shanghai-open-breakout" | "pdhl-breakout-h4" | "pweek-sweep" | "ny-1500-fade"
  | "inside-day-breakout" | "asian-fade-london" | "nr7-breakout" | "overlap-ema-pullback" | "london-orb";
export const EXP_SIZE = 0.5;
const M15 = 15 * 6e4, H = 36e5;
export const EXIT_UTC = 20;
export const MIN_RISK = 0.2, MIN_RISK_ATR = 0.05; // $ and share of the daily ATR: a narrower stop is noise (as the research)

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
  why: (v: Viewer, side: 1 | -1) => string; // why a signal fired, in one line
  lab: string; // the quant lab's verdict and where its report is
  /** Lab out-of-sample (2023-01 → 2025-06, after costs): average R and signals per weekday (scripts/lab/ledger.json). */
  oos: { exp: number; perDay: number };
  reserve?: true; // held back until a stopped method frees a place
  dropped?: true; // lost money out of sample in the lab: switched off for good, whatever is stored
  days?: readonly number[]; // UTC weekdays it can signal on (all when absent)
};

const hourOf = (b: Candle) => b.time.getUTCHours() + b.time.getUTCMinutes() / 60;
const isoDay = (b: Candle) => b.time.toISOString().slice(0, 10);
const weekday = (b: Candle) => b.time.getUTCDay() >= 1 && b.time.getUTCDay() <= 5;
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

// ---- Ported from the quant lab (scripts/lab/hypotheses/<id>.ts), at the parameters the lab chose in-sample ----

/** late-trend-drift (thr 65, s 0.25, rr 1): 17:00–19:00 UTC on a strong daily trend with the 4-hour agreeing, a close within 0.1 ATR of the day's extreme and 0.5 ATR past its open. */
function lateTrendSignals(m15: Candle[], s: AsianScores): ExpSignal[] {
  const out: ExpSignal[] = [];
  let day = "", o = NaN, hi = -Infinity, lo = Infinity, done = false;
  m15.forEach((b, i) => {
    if (isoDay(b) !== day) { day = isoDay(b); o = b.open; hi = -Infinity; lo = Infinity; done = false; }
    hi = Math.max(hi, b.high); lo = Math.min(lo, b.low);
    const h = hourOf(b), d = scoreAt(s.daily, i), atr = scoreAt(s.atrD, i) ?? NaN;
    if (done || h < 17 || h >= 19 || d === null || Math.abs(d) < 65 || !(atr > 0)) return;
    const side = Math.sign(d) as 1 | -1;
    if (sgn(scoreAt(s.h4, i)) !== side || side * (b.close - o) < 0.5 * atr) return;
    if (side > 0 ? b.close < hi - 0.1 * atr : b.close > lo + 0.1 * atr) return;
    done = true;
    out.push({ i, side, stop: b.close - side * 0.25 * atr, rr: 1 });
  });
  return out;
}

/** monday-gap-fill (g 0.1, s 1): at the close of Monday's 00:00 UTC bar, ≥ 0.1 ATR from Friday's last close → toward it; stop one gap beyond, target Friday's close. */
function mondayGapSignals(m15: Candle[], s: AsianScores): ExpSignal[] {
  const out: ExpSignal[] = [];
  let fri = NaN;
  m15.forEach((b, i) => {
    const wd = b.time.getUTCDay();
    if (wd === 5) { fri = b.close; return; }
    if (wd !== 1 || hourOf(b) !== 0 || !Number.isFinite(fri)) return;
    const gap = b.close - fri, atr = scoreAt(s.atrD, i) ?? NaN;
    fri = NaN;
    if (!(atr > 0) || !(Math.abs(gap) >= 0.1 * atr)) return;
    const side = gap > 0 ? -1 : 1;
    out.push({ i, side, stop: b.close - side * Math.abs(gap), rr: 1 });
  });
  return out;
}

/**
 * An opening-range breakout: the range of UTC hours [rFrom, rTo) (exactly `bars` bars), then the first close beyond it
 * in [from, to) with the daily trend (`daily`) and the 4-hour trend (`h4`) agreeing decides the day; stop the far edge.
 */
function rangeBreak(rFrom: number, rTo: number, bars: number, from: number, to: number, daily: boolean, h4: boolean, rr: number) {
  return (m15: Candle[], s: AsianScores): ExpSignal[] => {
    const out: ExpSignal[] = [];
    let day = "", hi = -Infinity, lo = Infinity, n = 0, done = false;
    m15.forEach((b, i) => {
      if (isoDay(b) !== day) { day = isoDay(b); hi = -Infinity; lo = Infinity; n = 0; done = false; }
      const h = hourOf(b);
      if (h >= rFrom && h < rTo) { hi = Math.max(hi, b.high); lo = Math.min(lo, b.low); n++; return; }
      if (done || h < from || h >= to || n !== bars) return;
      const side = b.close > hi ? 1 : b.close < lo ? -1 : 0;
      if (!side || (daily && sgn(scoreAt(s.daily, i)) !== side) || (h4 && sgn(scoreAt(s.h4, i)) !== side)) return;
      done = true;
      out.push({ i, side, stop: side > 0 ? lo : hi, rr });
    });
    return out;
  };
}

/** pdhl-breakout-h4 (k 0.35, rr 3): the first close beyond the last full UTC weekday's high/low 07:00–17:00 UTC with the 4-hour trend; stop 0.35 ATR. */
function pdhlSignals(m15: Candle[], s: AsianScores): ExpSignal[] {
  const out: ExpSignal[] = [];
  let day = "", cH = -Infinity, cL = Infinity, pH = NaN, pL = NaN, done = false;
  m15.forEach((b, i) => {
    if (!weekday(b)) return;
    if (isoDay(b) !== day) { day = isoDay(b); if (cH > -Infinity) { pH = cH; pL = cL; } cH = -Infinity; cL = Infinity; done = false; }
    cH = Math.max(cH, b.high); cL = Math.min(cL, b.low);
    const h = hourOf(b), atr = scoreAt(s.atrD, i) ?? NaN;
    if (done || h < 7 || h >= 17 || !Number.isFinite(pH) || !(atr > 0)) return;
    const side = b.close > pH ? 1 : b.close < pL ? -1 : 0;
    if (!side || sgn(scoreAt(s.h4, i)) !== side) return;
    done = true;
    out.push({ i, side, stop: b.close - side * 0.35 * atr, rr: 3 });
  });
  return out;
}

/** pweek-sweep (rr 2, poke 0): 07:00–18:00 UTC a bar past last week's high/low that closes back inside fades it; stop 0.02 ATR past today's extreme. One a day. */
function pweekSignals(m15: Candle[], s: AsianScores): ExpSignal[] {
  const out: ExpSignal[] = [];
  let wk = -1, cH = -Infinity, cL = Infinity, wH = NaN, wL = NaN, day = "", dH = -Infinity, dL = Infinity, done = false;
  m15.forEach((b, i) => {
    if (!weekday(b)) return;
    const monday = Math.floor((b.time.getTime() - (b.time.getUTCDay() - 1) * 864e5) / 864e5);
    if (monday !== wk) { wk = monday; if (cH > -Infinity) { wH = cH; wL = cL; } cH = -Infinity; cL = Infinity; }
    if (isoDay(b) !== day) { day = isoDay(b); dH = -Infinity; dL = Infinity; done = false; }
    cH = Math.max(cH, b.high); cL = Math.min(cL, b.low); dH = Math.max(dH, b.high); dL = Math.min(dL, b.low);
    const h = hourOf(b), atr = scoreAt(s.atrD, i) ?? NaN;
    if (done || h < 7 || h >= 18 || !Number.isFinite(wH) || !(atr > 0)) return;
    if (b.high > wH && b.close < wH) { done = true; out.push({ i, side: -1, stop: dH + 0.02 * atr, rr: 2 }); }
    else if (b.low < wL && b.close > wL) { done = true; out.push({ i, side: 1, stop: dL - 0.02 * atr, rr: 2 }); }
  });
  return out;
}

/** ny-1500-fade (k 0.3, rr 2): at the 15:00 UTC close a move of ≥ 0.3 ATR since the 13:30 open is faded; stop 0.05 ATR past the 13:30–15:00 extreme. */
function ny1500Signals(m15: Candle[], s: AsianScores): ExpSignal[] {
  const out: ExpSignal[] = [];
  let day = "", o = NaN, hi = -Infinity, lo = Infinity, n = 0;
  m15.forEach((b, i) => {
    if (isoDay(b) !== day) { day = isoDay(b); o = NaN; hi = -Infinity; lo = Infinity; n = 0; }
    const h = hourOf(b);
    if (h < 13.5 || h >= 15) return;
    if (h === 13.5) o = b.open;
    hi = Math.max(hi, b.high); lo = Math.min(lo, b.low); n++;
    const atr = scoreAt(s.atrD, i) ?? NaN, move = b.close - o;
    if (h !== 14.75 || n !== 6 || !(atr > 0) || !(Math.abs(move) >= 0.3 * atr)) return;
    const side = move > 0 ? -1 : 1;
    out.push({ i, side, stop: side < 0 ? hi + 0.05 * atr : lo - 0.05 * atr, rr: 2 });
  });
  return out;
}

/**
 * After a narrow day (`narrow` reads the last full UTC weekdays, oldest first), the first close beyond the last one's
 * high/low 07:00–17:00 UTC (with the daily trend when `daily`); stop at its middle.
 */
function narrowDayBreak(narrow: (days: { h: number; l: number }[]) => boolean, daily: boolean, rr: number) {
  return (m15: Candle[], s: AsianScores): ExpSignal[] => {
    const out: ExpSignal[] = [], days: { h: number; l: number }[] = [];
    let day = "", cH = -Infinity, cL = Infinity, done = false;
    m15.forEach((b, i) => {
      if (!weekday(b)) return;
      if (isoDay(b) !== day) { day = isoDay(b); if (cH > -Infinity) days.push({ h: cH, l: cL }); cH = -Infinity; cL = Infinity; done = false; }
      cH = Math.max(cH, b.high); cL = Math.min(cL, b.low);
      const h = hourOf(b), y = days.at(-1);
      if (done || h < 7 || h >= 17 || !y || !narrow(days)) return;
      const side = b.close > y.h ? 1 : b.close < y.l ? -1 : 0;
      if (!side || (daily && sgn(scoreAt(s.daily, i)) !== side)) return;
      done = true;
      out.push({ i, side, stop: (y.h + y.l) / 2, rr });
    });
    return out;
  };
}
/** inside-day-breakout (rr 2, trend daily): yesterday inside the day before. */
const insideDay = (days: { h: number; l: number }[]) => { const y = days.at(-1), y2 = days.at(-2); return !!y && !!y2 && y.h <= y2.h && y.l >= y2.l; };
/** nr7-breakout (rr 3, trend none): yesterday the narrowest of the last seven. */
const nr7 = (days: { h: number; l: number }[]) => days.length >= 7 && !days.slice(-7, -1).some((d) => d.h - d.l <= days.at(-1)!.h - days.at(-1)!.l);

/** asian-fade-london (rr 2, weak, poke 0.05): 07:00–10:00 UTC on a weak daily trend, a poke ≥ 0.05 ATR past the Asian range then a close back inside fades it; stop 0.02 ATR past the poke. */
function asianFadeSignals(m15: Candle[], s: AsianScores): ExpSignal[] {
  const out: ExpSignal[] = [];
  let day = "", aHi = -Infinity, aLo = Infinity, n = 0, sHi = -Infinity, sLo = Infinity, done = false;
  m15.forEach((b, i) => {
    if (isoDay(b) !== day) { day = isoDay(b); aHi = -Infinity; aLo = Infinity; n = 0; sHi = -Infinity; sLo = Infinity; done = false; }
    const h = hourOf(b);
    if (h < 7) { aHi = Math.max(aHi, b.high); aLo = Math.min(aLo, b.low); n++; return; }
    if (done || h >= 10 || n < 20) return;
    sHi = Math.max(sHi, b.high); sLo = Math.min(sLo, b.low);
    const atr = scoreAt(s.atrD, i) ?? NaN, d = scoreAt(s.daily, i), poke = 0.05 * atr;
    if (!(atr > 0) || !(d !== null && Math.abs(d) < 35)) return;
    const inside = b.close < aHi && b.close > aLo;
    if (inside && sHi > aHi + poke) { done = true; out.push({ i, side: -1, stop: sHi + 0.02 * atr, rr: 2 }); }
    else if (inside && sLo < aLo - poke) { done = true; out.push({ i, side: 1, stop: sLo - 0.02 * atr, rr: 2 }); }
  });
  return out;
}

/** overlap-ema-pullback (thr 65, rr 1.5): 12:00–16:00 UTC, |daily| ≥ 65 with the 4-hour agreeing, a dip to the 20 EMA closing back with the trend; stop 0.02 ATR past the last 3 bars. */
function overlapEmaSignals(m15: Candle[], s: AsianScores): ExpSignal[] {
  const out: ExpSignal[] = [], e = ema(m15.map((c) => c.close), 20);
  for (let i = 2; i < m15.length; i++) {
    const b = m15[i], h = hourOf(b);
    if (h < 12 || h >= 16 || !Number.isFinite(e[i])) continue;
    const d = scoreAt(s.daily, i) ?? 0, f = scoreAt(s.h4, i) ?? 0, atr = scoreAt(s.atrD, i) ?? NaN;
    if (!(atr > 0)) continue;
    const lows = Math.min(m15[i].low, m15[i - 1].low, m15[i - 2].low), highs = Math.max(m15[i].high, m15[i - 1].high, m15[i - 2].high);
    if (d >= 65 && f > 0 && b.low <= e[i] && b.close > e[i] && b.close > b.open) out.push({ i, side: 1, stop: lows - 0.02 * atr, rr: 1.5 });
    else if (d <= -65 && f < 0 && b.high >= e[i] && b.close < e[i] && b.close < b.open) out.push({ i, side: -1, stop: highs + 0.02 * atr, rr: 1.5 });
  }
  return out;
}

const KILL = (id: string) => `lab KILL 2026-12-05, scripts/lab/reports/${id}.md`;

export const EXP_RULES: readonly ExpRule[] = [
  {
    // The lab's exp-ny-orb-pml (WATCH): the same rule with the quality filter (setup/quality.ts), which replaced the unfiltered one (KILL).
    id: "exp-ny-orb", lab: "lab WATCH 2026-12-05 with the quality filter, scripts/lab/reports/exp-ny-orb-pml.md", oos: { exp: 0.097, perDay: 0.52 }, from: 14, to: 17, exit: "same20", signals: orbSignals,
    name: (v) => v.t("Нью-Йоркийн 30 минутын нээлтийн breakout", "New York 30-minute opening-range breakout"),
    entry: (v) => v.t(`${at(v, 13.5)}–${at(v, 14)} (${v.zone}) цагийн хүрээнээс 4 цагийн trend-ийн чиглэлд гарсан эхний 15 минутын хаалтаар, чанарын шүүлтүүр хожих магадлалтай гэж үнэлбэл орно. Stop хүрээний нөгөө талд, target 1.5R.`, `The first 15-minute close outside the ${at(v, 13.5)}–${at(v, 14)} (${v.zone}) range in the 4-hour trend's direction, if the quality filter rates it likely to win. Stop at the far side of the range, target 1.5R.`),
    why: (v, d) => (d > 0 ? v.t("Нью-Йоркийн нээлтийн хүрээг дээш эвдэв, 4ц trend өсөх", "Broke the New York opening range up, 4h trend up") : v.t("Нью-Йоркийн нээлтийн хүрээг доош эвдэв, 4ц trend буурах", "Broke the New York opening range down, 4h trend down")),
  },
  {
    id: "exp-smc-ob", lab: KILL("exp-smc-ob"), oos: { exp: 0.152, perDay: 0.18 }, from: 7, to: 18, exit: "same20", signals: smcSignals,
    name: (v) => v.t("SMC order block (4 цагийн trend, 3R)", "SMC order block (4-hour trend, 3R)"),
    entry: (v) => v.t("Үнэ сүүлийн swing-ийг цохиж (sweep) буцаад бүтцээ эвдэхэд үүссэн order block-т эргэн ирж, түүнээс trend-ийн чиглэлд хаагдвал орно. Stop sweep-ийн цаана, target 3R.", "Price sweeps the last swing, breaks structure the other way, comes back to the order block it left and closes out of it with the 4-hour trend. Stop beyond the sweep, target 3R."),
    why: (v, d) => (d > 0 ? v.t("Доод swing-ийг sweep хийж бүтэц дээш эвдээд order block-оос дээш хаагдав, 4ц trend өсөх", "Swept a low, broke structure up and closed up out of the order block, 4h trend up") : v.t("Дээд swing-ийг sweep хийж бүтэц доош эвдээд order block-оос доош хаагдав, 4ц trend буурах", "Swept a high, broke structure down and closed down out of the order block, 4h trend down")),
  },
  {
    id: "exp-rsi-pullback", lab: KILL("exp-rsi-pullback"), oos: { exp: -0.02, perDay: 0.85 }, from: 7, to: 18, exit: "same20", signals: rsiSignals,
    name: (v) => v.t("Trend доторх RSI 40/60 pullback", "RSI 40/60 pullback in trend"),
    entry: (v) => v.t("4 цагийн trend хүчтэй үед 15 минутын RSI 40-өөс доош орж буцаж гарвал авна (уналтын trend-д 60-аас эсрэгээр). Stop өдрийн ATR-ийн 0.2, target 2R.", "In a strong 4-hour trend, buy when the 15-minute RSI dips below 40 and climbs back over it (sell below 60 in a downtrend). Stop 0.2 of the daily ATR, target 2R."),
    why: (v, d) => (d > 0 ? v.t("4ц trend хүчтэй өсөх, RSI 40-өөс доош орж буцаж гарав", "Strong 4h uptrend, RSI dipped under 40 and came back") : v.t("4ц trend хүчтэй буурах, RSI 60-аас дээш гарч буцаж орлоо", "Strong 4h downtrend, RSI rose over 60 and came back")),
  },
  {
    id: "late-trend-drift", lab: KILL("late-trend-drift"), oos: { exp: 0.108, perDay: 0.07 }, from: 17, to: 19, exit: "same20", signals: lateTrendSignals,
    name: (v) => v.t("Оройн trend үргэлжлэл", "Late trend drift"),
    entry: (v) => v.t(`Өдрийн trend хүчтэй (65+), 4 цагийнх ижил чиглэлтэй өдөр ${at(v, 17)}–${at(v, 19)} (${v.zone}) цагт үнэ өдрийн оргил (ёроол)-ын ойролцоо хаагдвал trend-ийн чиглэлд орно. Stop өдрийн ATR-ийн 0.25, target 1R.`, `On a strong trend day (daily 65+, 4-hour agreeing), a ${at(v, 17)}–${at(v, 19)} (${v.zone}) close near the day's high (low) is the entry with the trend. Stop 0.25 of the daily ATR, target 1R.`),
    why: (v, d) => (d > 0 ? v.t("Хүчтэй өсөх trend өдөр, үнэ өдрийн оргилын ойролцоо хаагдав", "Strong up day, price closed near the day's high") : v.t("Хүчтэй буурах trend өдөр, үнэ өдрийн ёроолын ойролцоо хаагдав", "Strong down day, price closed near the day's low")),
  },
  {
    id: "monday-gap-fill", lab: KILL("monday-gap-fill"), dropped: true, oos: { exp: 0.06, perDay: 0.09 }, from: 0, to: 0.25, exit: "same20", signals: mondayGapSignals, days: [1],
    name: (v) => v.t("Даваа гарагийн gap нөхөлт", "Monday gap fill"),
    entry: (v) => v.t(`Даваа гарагийн ${at(v, 0)} (${v.zone}) лааны хаалт баасан гарагийн хаалтаас өдрийн ATR-ийн 0.1-ээс хол байвал баасны хаалт руу чиглэн орно. Target баасны хаалт, stop gap-ийн хэмжээгээр цааш.`, `When Monday's ${at(v, 0)} (${v.zone}) candle closes at least 0.1 daily ATR from Friday's close, trade back toward it. Target Friday's close, stop one gap beyond.`),
    why: (v, d) => (d > 0 ? v.t("Даваа гарагт доош gap: баасны хаалт руу буцахыг хүлээнэ", "Monday gap down: expecting a return to Friday's close") : v.t("Даваа гарагт дээш gap: баасны хаалт руу буцахыг хүлээнэ", "Monday gap up: expecting a return to Friday's close")),
  },
  {
    id: "shanghai-open-breakout", lab: KILL("shanghai-open-breakout"), oos: { exp: 0.005, perDay: 0.45 }, from: 1, to: 5, exit: "same20", signals: rangeBreak(0, 1, 4, 1, 5, true, true, 3),
    name: (v) => v.t("Шанхайн нээлтийн breakout", "Shanghai open breakout"),
    entry: (v) => v.t(`${at(v, 0)}–${at(v, 1)} (${v.zone}) цагийн хүрээнээс ${at(v, 1)}–${at(v, 5)} цагт өдөр ба 4 цагийн trend-ийн чиглэлд гарсан эхний 15 минутын хаалтаар орно. Stop хүрээний нөгөө талд, target 3R.`, `The first 15-minute close outside the ${at(v, 0)}–${at(v, 1)} (${v.zone}) range between ${at(v, 1)} and ${at(v, 5)}, with the daily and 4-hour trends. Stop at the far side of the range, target 3R.`),
    why: (v, d) => (d > 0 ? v.t("Шанхайн нээлтийн хүрээг дээш эвдэв, өдрийн + 4ц trend өсөх", "Broke the Shanghai opening range up, daily + 4h trend up") : v.t("Шанхайн нээлтийн хүрээг доош эвдэв, өдрийн + 4ц trend буурах", "Broke the Shanghai opening range down, daily + 4h trend down")),
  },
  {
    id: "pdhl-breakout-h4", lab: KILL("pdhl-breakout-h4"), oos: { exp: -0.027, perDay: 0.62 }, from: 7, to: 17, exit: "same20", signals: pdhlSignals,
    name: (v) => v.t("Өчигдрийн оргил/ёроолын breakout", "Yesterday's high/low breakout"),
    entry: (v) => v.t(`${at(v, 7)}–${at(v, 17)} (${v.zone}) цагт өчигдрийн оргилоос дээш (ёроолоос доош) 4 цагийн trend-ийн чиглэлд хаагдсан эхний 15 минутын лаагаар орно. Stop өдрийн ATR-ийн 0.35, target 3R.`, `The first 15-minute close above yesterday's high (below its low) between ${at(v, 7)} and ${at(v, 17)} (${v.zone}) in the 4-hour trend's direction. Stop 0.35 of the daily ATR, target 3R.`),
    why: (v, d) => (d > 0 ? v.t("Өчигдрийн оргилыг дээш эвдэв, 4ц trend өсөх", "Broke yesterday's high, 4h trend up") : v.t("Өчигдрийн ёроолыг доош эвдэв, 4ц trend буурах", "Broke yesterday's low, 4h trend down")),
  },
  {
    id: "pweek-sweep", lab: KILL("pweek-sweep"), dropped: true, oos: { exp: -0.057, perDay: 0.27 }, from: 7, to: 18, exit: "same20", signals: pweekSignals,
    name: (v) => v.t("Өмнөх 7 хоногийн оргил/ёроолын sweep", "Last week's high/low sweep"),
    entry: (v) => v.t(`${at(v, 7)}–${at(v, 18)} (${v.zone}) цагт үнэ өмнөх 7 хоногийн оргилоос дээш (ёроолоос доош) гараад тэр лаа дотогшоо хаагдвал эсрэг чиглэлд орно. Stop өнөөдрийн оргил (ёроол)-ын цаана, target 2R.`, `Between ${at(v, 7)} and ${at(v, 18)} (${v.zone}), a candle that runs past last week's high (low) and closes back inside is faded. Stop beyond today's extreme, target 2R.`),
    why: (v, d) => (d > 0 ? v.t("Өмнөх 7 хоногийн ёроолоос доош гараад буцаж хаагдав (хуурамч эвдрэл)", "Ran under last week's low and closed back inside (false break)") : v.t("Өмнөх 7 хоногийн оргилоос дээш гараад буцаж хаагдав (хуурамч эвдрэл)", "Ran over last week's high and closed back inside (false break)")),
  },
  {
    id: "ny-1500-fade", lab: KILL("ny-1500-fade"), dropped: true, oos: { exp: -0.102, perDay: 0.26 }, from: 14.75, to: 15, exit: "same20", signals: ny1500Signals,
    name: (v) => v.t("Нью-Йоркийн огцом хөдөлгөөний эсрэг", "New York spike fade"),
    entry: (v) => v.t(`${at(v, 13.5)}-аас ${at(v, 15)} (${v.zone}) хүртэл үнэ өдрийн ATR-ийн 0.3-аас их хөдөлсөн бол ${at(v, 15)}-ийн хаалтаар эсрэг чиглэлд орно. Stop тэр хугацааны оргил (ёроол)-ын цаана, target 2R.`, `When price has moved at least 0.3 daily ATR from ${at(v, 13.5)} to ${at(v, 15)} (${v.zone}), fade it at the ${at(v, 15)} close. Stop beyond that move's extreme, target 2R.`),
    why: (v, d) => (d > 0 ? v.t("Нью-Йоркийн нээлтээс хойш хэт хурдан унасан: эсрэг чиглэлд", "Fell too fast since the New York open: fading it") : v.t("Нью-Йоркийн нээлтээс хойш хэт хурдан өссөн: эсрэг чиглэлд", "Rose too fast since the New York open: fading it")),
  },
  {
    id: "inside-day-breakout", lab: KILL("inside-day-breakout"), dropped: true, oos: { exp: -0.116, perDay: 0.09 }, from: 7, to: 17, exit: "same20", signals: narrowDayBreak(insideDay, true, 2),
    name: (v) => v.t("Inside day breakout", "Inside day breakout"),
    entry: (v) => v.t(`Өчигдөр өмнөх өдрийнхөө хүрээн дотор байсан (inside day) бол ${at(v, 7)}–${at(v, 17)} (${v.zone}) цагт өчигдрийн оргил (ёроол)-оос өдрийн trend-ийн чиглэлд гарсан эхний хаалтаар орно. Stop өчигдрийн дунд, target 2R.`, `After an inside day, the first close beyond yesterday's high (low) between ${at(v, 7)} and ${at(v, 17)} (${v.zone}) with the daily trend. Stop at yesterday's middle, target 2R.`),
    why: (v, d) => (d > 0 ? v.t("Inside day-ийн оргилыг дээш эвдэв, өдрийн trend өсөх", "Broke the inside day's high, daily trend up") : v.t("Inside day-ийн ёроолыг доош эвдэв, өдрийн trend буурах", "Broke the inside day's low, daily trend down")),
  },
  {
    id: "asian-fade-london", lab: KILL("asian-fade-london"), dropped: true, oos: { exp: -0.118, perDay: 0.08 }, from: 7, to: 10, exit: "same20", signals: asianFadeSignals,
    name: (v) => v.t("Лондонгийн хуурамч эвдрэл (Азийн хүрээ)", "London false break of the Asian range"),
    entry: (v) => v.t(`Өдрийн trend сул үед ${at(v, 7)}–${at(v, 10)} (${v.zone}) цагт үнэ Азийн хүрээнээс гараад буцаж дотогшоо хаагдвал эсрэг чиглэлд орно. Stop гарсан цэгийн цаана, target 2R.`, `On a weak daily trend, when London pokes out of the Asian range and closes back inside between ${at(v, 7)} and ${at(v, 10)} (${v.zone}), fade it. Stop beyond the poke, target 2R.`),
    why: (v, d) => (d > 0 ? v.t("Лондон Азийн хүрээнээс доош гараад буцаж орлоо (хуурамч эвдрэл), өдрийн trend сул", "London broke under the Asian range and came back (false break), daily trend weak") : v.t("Лондон Азийн хүрээнээс дээш гараад буцаж орлоо (хуурамч эвдрэл), өдрийн trend сул", "London broke over the Asian range and came back (false break), daily trend weak")),
  },
  {
    id: "nr7-breakout", lab: KILL("nr7-breakout"), dropped: true, oos: { exp: -0.137, perDay: 0.12 }, from: 7, to: 17, exit: "same20", signals: narrowDayBreak(nr7, false, 3),
    name: (v) => v.t("NR7 breakout", "NR7 breakout"),
    entry: (v) => v.t(`Өчигдөр сүүлийн 7 өдрийн хамгийн нарийн өдөр (NR7) байсан бол ${at(v, 7)}–${at(v, 17)} (${v.zone}) цагт өчигдрийн оргил (ёроол)-оос гарсан эхний хаалтаар орно. Stop өчигдрийн дунд, target 3R.`, `After the narrowest day of the last seven (NR7), the first close beyond yesterday's high (low) between ${at(v, 7)} and ${at(v, 17)} (${v.zone}). Stop at yesterday's middle, target 3R.`),
    why: (v, d) => (d > 0 ? v.t("NR7 өдрийн (7 хоногийн хамгийн нарийн) оргилыг дээш эвдэв", "Broke the NR7 day's high (the narrowest of seven)") : v.t("NR7 өдрийн (7 хоногийн хамгийн нарийн) ёроолыг доош эвдэв", "Broke the NR7 day's low (the narrowest of seven)")),
  },
  {
    id: "overlap-ema-pullback", lab: KILL("overlap-ema-pullback"), dropped: true, oos: { exp: -0.163, perDay: 0.43 }, from: 12, to: 16, exit: "same20", signals: overlapEmaSignals,
    name: (v) => v.t("Лондон–Нью-Йорк давхцлын EMA pullback", "London–New York overlap EMA pullback"),
    entry: (v) => v.t(`Өдрийн trend хүчтэй (65+), 4 цагийнх ижил үед ${at(v, 12)}–${at(v, 16)} (${v.zone}) цагт 15 минутын лаа 20 EMA-д хүрээд trend-ийн чиглэлд хаагдвал орно. Stop сүүлийн 3 лааны оргил (ёроол)-ын цаана, target 1.5R.`, `In a strong daily trend (65+) with the 4-hour agreeing, a 15-minute candle that touches the 20 EMA and closes back with the trend between ${at(v, 12)} and ${at(v, 16)} (${v.zone}). Stop beyond the last 3 candles, target 1.5R.`),
    why: (v, d) => (d > 0 ? v.t("Хүчтэй өсөх trend-д үнэ 20 EMA руу буцаад дээш хаагдав", "Strong uptrend: pulled back to the 20 EMA and closed up") : v.t("Хүчтэй буурах trend-д үнэ 20 EMA руу буцаад доош хаагдав", "Strong downtrend: pulled back to the 20 EMA and closed down")),
  },
  {
    id: "london-orb", lab: KILL("london-orb"), oos: { exp: -0.186, perDay: 0.36 }, dropped: true, from: 8, to: 11, exit: "same20", signals: rangeBreak(7, 8, 4, 8, 11, true, true, 3),
    name: (v) => v.t("Лондонгийн нээлтийн breakout", "London open breakout"),
    entry: (v) => v.t(`${at(v, 7)}–${at(v, 8)} (${v.zone}) цагийн хүрээнээс ${at(v, 8)}–${at(v, 11)} цагт өдөр ба 4 цагийн trend-ийн чиглэлд гарсан эхний 15 минутын хаалтаар орно. Stop хүрээний нөгөө талд, target 3R.`, `The first 15-minute close outside the ${at(v, 7)}–${at(v, 8)} (${v.zone}) range between ${at(v, 8)} and ${at(v, 11)}, with the daily and 4-hour trends. Stop at the far side of the range, target 3R.`),
    why: (v, d) => (d > 0 ? v.t("Лондонгийн нээлтийн хүрээг дээш эвдэв, өдрийн + 4ц trend өсөх", "Broke the London opening range up, daily + 4h trend up") : v.t("Лондонгийн нээлтийн хүрээг доош эвдэв, өдрийн + 4ц trend буурах", "Broke the London opening range down, daily + 4h trend down")),
  },
];
export const EXP_IDS: readonly ExpId[] = EXP_RULES.map((r) => r.id);
export const expRuleOf = (id: string): ExpRule | undefined => EXP_RULES.find((r) => r.id === id);
export const isExpId = (id: string): id is ExpId => (EXP_IDS as readonly string[]).includes(id);

export type ExpEnd = { kind: "WIN" | "LOSS" | "TIME"; r: number; at: Date };
export type ExpTrade = { i: number; side: 1 | -1; entry: number; stop: number; target: number; rr: number; at: Date; exitAt: Date; end: ExpEnd | null };

/**
 * Every entry the rule takes on these bars: inside its hours and before 20:00 UTC, outside news windows, a stop of at
 * least $0.20 and 0.05 daily ATR, one open at a time (a signal on the bar the last trade closed in waits, as in the lab). Each is walked as signalOutcome judges a signal: entry at the
 * signal bar's close, the first bar touching the stop (checked first) or the target decides, else closed at 20:00 UTC
 * at the last bar's close (once a later bar exists or `now` has passed it). `end` is null while it is still open.
 * `skip`: the signals the quality filter turned down (setup/quality.ts qualitySkips, `${id}@${close ms}`); such a trade is
 * not returned but still holds the method's one place until it would have closed, as in the lab.
 */
export function expTrades(rule: ExpRule, m15: Candle[], s: AsianScores, news: Date[], now = Infinity, skip?: ReadonlySet<string>): ExpTrade[] {
  const out: ExpTrade[] = [];
  let busy = -Infinity;
  for (const c of rule.signals(m15, s)) {
    const b = m15[c.i], h = hourOf(b), t = b.time.getTime() + M15;
    if (h < rule.from || h >= rule.to || t <= busy) continue; // as the lab: not on the bar the last trade closed in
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
    busy = end ? end.at.getTime() : Infinity;
    if (!skip?.has(`${rule.id}@${t}`)) out.push({ i: c.i, side: c.side, entry, stop: c.stop, target, rr: c.rr, at: new Date(t), exitAt: new Date(exitAt), end });
  }
  return out;
}

/** The rule read now, like rangeSetup: live (ACTIVE, half size), waiting in its hours (WATCH), before them (FORMING), or off. */
export function expSetup(rule: ExpRule, m15: Candle[], s: AsianScores, news: Date[], now: Date, v: Viewer = MN_VIEWER, skip?: ReadonlySet<string>): SetupNow {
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
  if (rule.days && !rule.days.includes(now.getUTCDay())) return off(t("Өнөөдөр энэ аргын өдөр биш", "Not this method's day"), rule.entry(v), { checks: [trendCheck], window });
  const last = expTrades(rule, m15, s, news, now.getTime(), skip).filter((x) => dayOf(x.at.getTime()) === today).at(-1);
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
  // A signal today that a release window held back: said so, rather than "waiting".
  const held = rule.signals(m15, s).some((c) => { const b = m15[c.i], h = hourOf(b), t0 = b.time.getTime() + M15; return dayOf(t0) === today && h >= rule.from && h < rule.to && inNewsWindow(new Date(t0), news, DEFAULT_PARAMS); });
  if ([...(skip ?? [])].some((x) => x.startsWith(`${rule.id}@`) && dayOf(+x.split("@")[1]) === today)) return off(t("Чанарын шүүлтүүр алгассан", "Skipped by the quality filter"), t("Өнөөдрийн дохиог чанарын шүүлтүүр хожих магадлал багатай гэж үнэлсэн тул авсангүй.", "The quality filter rated today's signal unlikely to win, so it was not taken."), { checks: [trendCheck], window });
  const skipped = t("Мэдээний улмаас алгассан", "Skipped for a release");
  if (held && hour >= rule.to) return off(skipped, t("Дохио чухал мэдээний өмнөх 30, дараах 60 минутад гарсан тул орохгүй.", "The signal came within 30 minutes before or 60 after an important release, so it was not taken."), { checks: [trendCheck], window });
  if (held && hour >= rule.from) return { ...off(skipped, rule.entry(v), { checks: [trendCheck], window }), status: "WATCH" };
  if (hour < rule.from) return { ...off(t(`Дохионы цаг ${at(v, rule.from)} (${zone})-д эхэлнэ`, `Signals start at ${at(v, rule.from)} (${zone})`), rule.entry(v), { checks: [trendCheck], window }), status: "FORMING" };
  if (hour >= rule.to) return off(t("Өнөөдөр дохио гараагүй", "No signal today"), t(`Дохионы цаг ${hours} дууссан.`, `The signal hours ${hours} are over.`), { checks: [trendCheck], window });
  return { ...off(t("Орох нөхцөлийг хүлээж байна", "Waiting for the entry"), rule.entry(v), { checks: [trendCheck], window }), status: "WATCH" };
}
