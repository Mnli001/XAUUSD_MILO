/**
 * Breakout vs pullback vs retest entries on the LIVE gold session rules (src/lib/setup/sessionRules.ts, live exits:
 * time exits as deployed). The signal is the same everywhere: the first trend-agreeing 15m close outside the range.
 * Only the entry differs:
 *   breakout  next bar's open (live)
 *   pullback  limit halfway back from the breakout close to the range edge
 *   retest    limit at the range edge
 * Limits live until the rule's entryTo hour; a bar touching the limit fills it (an open already past it fills at
 * the open). Every leg: stop = range middle, target = rr × its own risk. On the fill bar only the stop is checked.
 * Costs: $0.30 spread on every fill, $0.25/oz swap a night held (Wednesday ×3). R net of swap.
 * Drawdown and streaks in CLOSE order; account = fixed % of the closed balance at entry, legs sized by weight.
 *   npx tsx scripts/gold-entry-modes.ts
 */
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { alignClosed } from "../src/lib/bot/backtest";
import { atrSeries, type Candle } from "../src/lib/analysis/indicators";
import { scoreSeries } from "../src/lib/bot/strategy";
import { SESSION_RULES, type SessionRule } from "../src/lib/setup/sessionRules";

const M15 = 15 * 6e4, H = 36e5, DAY = 864e5, HOLE = 4 * DAY, SPREAD = 0.3, FLOOR = 0.2, SWAP = 0.25, CUT = Date.UTC(2023, 0, 1);
const FILES = path.join(homedir(), "AppData", "Roaming", "MetaQuotes", "Terminal", "Common", "Files");
const lastSunday = (y: number, m: number) => { const d = new Date(Date.UTC(y, m + 1, 0, 1)); d.setUTCDate(d.getUTCDate() - d.getUTCDay()); return d.getTime(); };
const offsetH = (s: number) => { const y = new Date(s).getUTCFullYear(), a = s - 2 * H; return a >= lastSunday(y, 2) && a < lastSunday(y, 9) ? 3 : 2; };
const STEP: Record<string, number> = { m15: M15, h4: 4 * H, d1: DAY };
function inWeekendGap(time: Date, stepMs: number) {
  const t = time.getTime(), fri = Math.floor(t / DAY) * DAY - ((time.getUTCDay() + 2) % 7) * DAY + 22 * H;
  return t >= fri && t + stepMs <= fri + 2 * DAY;
}
function load(tf: string): Candle[] {
  const rows = readFileSync(path.join(FILES, `xau_${tf}.csv`), "latin1").trim().split(/\r?\n/).slice(1);
  return rows.map((l) => { const [t, o, h, lo, c] = l.split(",").map(Number), s = t * 1000; return { time: new Date(s - offsetH(s) * H), open: o, high: h, low: lo, close: c }; })
    .filter((c) => !inWeekendGap(c.time, STEP[tf]));
}
const m15 = load("m15").filter((b) => b.time.getUTCFullYear() >= 2019), h4 = load("h4"), d1 = load("d1");
const t = m15.map((c) => c.time.getTime()), dec = t.map((x) => x + M15);
const daily = alignClosed(dec, d1, scoreSeries(d1), "1day"), four = alignClosed(dec, h4, scoreSeries(h4), "4h");
const atrD = alignClosed(dec, d1, atrSeries(d1), "1day").map((x) => x ?? NaN);
const sgn = (x: number | null) => (x === null ? 0 : Math.sign(x));
const dayKey = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const rolloverOf = (d0: number) => { const y = new Date(d0).getUTCFullYear(), noon = d0 + 12 * H; return d0 + (noon >= lastSunday(y, 2) && noon < lastSunday(y, 9) ? 21 : 22) * H; };
function swapNights(a: number, b: number) {
  let n = 0;
  for (let d0 = Math.floor(a / DAY) * DAY; d0 < b; d0 += DAY) { const r = rolloverOf(d0); if (r > a && r < b) n += new Date(d0).getUTCDay() === 3 ? 3 : 1; }
  return n;
}

type Leg = { kind: string; w: number; at: number; end: number; r: number; year: number; why: string; entry: number; stop: number; fillAt: number };
/** From the fill bar j: stop first (also on the fill bar), target from the next bar, time exit at exitAt. */
function walk(j0: number, side: number, entry: number, stop: number, target: number, exitAt: number) {
  for (let j = j0; j < m15.length; j++) {
    const c = m15[j];
    if (j > j0 && t[j] - t[j - 1] > HOLE) return null;
    if (j > j0 && t[j] >= exitAt) return { px: c.open, end: t[j], why: "TIME" };
    if (side > 0 ? c.low <= stop : c.high >= stop) return { px: j === j0 ? stop : side > 0 ? Math.min(stop, c.open) : Math.max(stop, c.open), end: t[j] + M15, why: "SL" };
    if (j > j0 && (side > 0 ? c.high >= target : c.low <= target)) return { px: target, end: t[j] + M15, why: "TP" };
  }
  return null;
}
/** First bar from j0 (until `until`) that reaches the limit; an open already past it fills at the open. */
function fillLimit(j0: number, side: number, limit: number, until: number): { j: number; px: number } | null {
  for (let j = j0; j < m15.length && t[j] < until; j++) {
    const c = m15[j];
    if (side > 0 ? c.open <= limit : c.open >= limit) return { j, px: c.open };
    if (side > 0 ? c.low <= limit : c.high >= limit) return { j, px: limit };
  }
  return null;
}

type Mode = { key: string; label: string; legs: { kind: "breakout" | "pullback" | "retest"; w: number }[] };
const MODES: Mode[] = [
  { key: "bo", label: "Breakout (одоогийн)", legs: [{ kind: "breakout", w: 1 }] },
  { key: "pb", label: "Pullback 50%", legs: [{ kind: "pullback", w: 1 }] },
  { key: "rt", label: "Retest (хүрээний ирмэг)", legs: [{ kind: "retest", w: 1 }] },
  { key: "all3", label: "Гурвуулаа, тус бүр 1/3", legs: [{ kind: "breakout", w: 1 / 3 }, { kind: "pullback", w: 1 / 3 }, { kind: "retest", w: 1 / 3 }] },
  { key: "bo+rt", label: "Breakout 1/2 + retest 1/2", legs: [{ kind: "breakout", w: 0.5 }, { kind: "retest", w: 0.5 }] },
];

function run(rule: SessionRule, mode: Mode, signals: { n: number }): Leg[] {
  const out: Leg[] = [];
  let day = "", hi = -Infinity, lo = Infinity, n = 0, done = false;
  for (let i = 0; i < m15.length - 1; i++) {
    const b = m15[i], k = dayKey(t[i]);
    if (k !== day) { day = k; hi = -Infinity; lo = Infinity; n = 0; done = false; }
    const h = b.time.getUTCHours() + b.time.getUTCMinutes() / 60;
    if (h >= rule.rangeFrom && h < rule.rangeTo) { hi = Math.max(hi, b.high); lo = Math.min(lo, b.low); n++; continue; }
    if (done || h < rule.rangeTo || h >= rule.entryTo || n < rule.minBars) continue;
    const side = b.close > hi ? 1 : b.close < lo ? -1 : 0;
    if (!side) continue;
    const d = daily[i], f = four[i];
    if (sgn(d) !== side || sgn(f) !== side) continue;
    done = true; // the first trend-agreeing breakout decides the day (as live)
    const mid = (hi + lo) / 2;
    if (!(Math.abs(b.close - mid) >= rule.minStopAtr * atrD[i])) continue;
    if (rule.minDailyScore && Math.abs(d!) < rule.minDailyScore) continue;
    const d0 = Date.parse(`${k}T00:00:00Z`), fri = new Date(d0).getUTCDay() === 5;
    const exitAt = rule.exit === "same20" || fri ? d0 + 20 * H : d0 + 31 * H, until = d0 + rule.entryTo * H;
    signals.n++;
    const edge = side > 0 ? hi : lo;
    for (const leg of mode.legs) {
      let j: number, px: number;
      if (leg.kind === "breakout") { j = i + 1; px = m15[j].open; if (side * (px - mid) <= 0) continue; }
      else {
        const f2 = fillLimit(i + 1, side, leg.kind === "retest" ? edge : b.close - 0.5 * (b.close - edge), until);
        if (!f2) continue;
        ({ j, px } = f2);
      }
      const entry = px + side * SPREAD, risk = side * (entry - mid);
      if (!(risk > FLOOR)) continue;
      const ex = walk(j, side, entry, mid, entry + side * rule.rr * risk, exitAt);
      if (!ex) continue;
      const r = (side * (ex.px - entry) - SWAP * swapNights(t[j], ex.end)) / risk;
      out.push({ kind: leg.kind, w: leg.w, at: t[i], end: ex.end, r, year: new Date(t[i]).getUTCFullYear(), why: ex.why, entry, stop: mid, fillAt: t[j] });
    }
  }
  return out;
}

const YEARS = (t.at(-1)! - t[0]) / (365.25 * DAY);
function account(legs: Leg[], pct: number) {
  const open: { end: number; pnl: number }[] = [];
  let bal = 100_000, pk = bal, dd = 0;
  const settle = (tm: number) => { open.sort((a, b) => a.end - b.end); while (open.length && open[0].end <= tm) { bal += open.shift()!.pnl; pk = Math.max(pk, bal); dd = Math.max(dd, (pk - bal) / pk); } };
  for (const x of [...legs].sort((a, b) => a.fillAt - b.fillAt)) { settle(x.fillAt); open.push({ end: x.end, pnl: bal * (pct / 100) * x.w * x.r }); }
  settle(Infinity);
  return `${pct}%: жилд ${(100 * (Math.pow(bal / 1e5, 1 / YEARS) - 1)).toFixed(1)}%, уналт ${(100 * dd).toFixed(1)}%`;
}
function report(mode: Mode) {
  const sig = { n: 0 }, legs = SESSION_RULES.flatMap((r) => run(r, mode, sig));
  // one row per signal day: the legs' weighted R summed (a day with no fill is not a trade)
  const byDay = new Map<string, { r: number; end: number; year: number }>();
  for (const x of legs) { const key = `${x.at}`; const q = byDay.get(key) ?? { r: 0, end: 0, year: x.year }; q.r += x.w * x.r; q.end = Math.max(q.end, x.end); byDay.set(key, q); }
  const days = [...byDay.values()].sort((a, b) => a.end - b.end);
  let g = 0, l = 0, cum = 0, pk = 0, dd = 0, lossRun = 0, st = 0, w = 0;
  for (const x of days) { if (x.r > 0) { g += x.r; w++; } else l -= x.r; cum += x.r; pk = Math.max(pk, cum); dd = Math.max(dd, pk - cum); lossRun = x.r < 0 ? lossRun + 1 : 0; st = Math.max(st, lossRun); }
  const sumIf = (f: (y: number) => boolean) => days.filter((x) => f(x.year)).reduce((s, x) => s + x.r, 0);
  const fills = mode.legs.map((lg) => `${lg.kind} ${((100 * legs.filter((x) => x.kind === lg.kind).length) / sig.n).toFixed(0)}%`).join(", ");
  console.log(`\n== ${mode.label}\n   дохио ${sig.n} · арилжаатай өдөр ${days.length} · биелсэн: ${fills}`);
  console.log(`   нийт ${cum >= 0 ? "+" : ""}${cum.toFixed(1)}R · PF ${(g / l).toFixed(2)} · хожил ${((100 * w) / days.length).toFixed(0)}% · уналт ${dd.toFixed(1)}R · дараалсан алдагдал ${st} · 2019–22 ${sumIf((y) => y < 2023).toFixed(1)}R · 2023→ ${sumIf((y) => y >= 2023).toFixed(1)}R`);
  console.log("   жилээр: " + [...new Set(days.map((x) => x.year))].sort().map((y) => `${y} ${sumIf((z) => z === y).toFixed(1)}`).join(" · "));
  console.log(`   $100k данс: ${account(legs, 1)} · ${account(legs, 2)}`);
  return legs;
}
const keep = MODES.map(report);
// sample of retest fills, for checking by hand against the candles
const rt = keep[2].filter((x) => x.year === 2026).slice(-3);
for (const x of rt) console.log(`retest: signal ${new Date(x.at + M15).toISOString().slice(0, 16)} fill ${new Date(x.fillAt).toISOString().slice(0, 16)} entry ${x.entry.toFixed(2)} stop ${x.stop.toFixed(2)} ${x.why} ${x.r.toFixed(2)}R`);
