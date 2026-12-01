/**
 * Every gold trade the LIVE session rules (src/lib/setup/sessionRules.ts) would have taken, chart only, no balance:
 * entry, SL, TP, pips, RR, exit and result per trade. Same engine as scripts/multi-symbol-research.ts (liveTrades/walk).
 * Pip = $0.10 of gold price. Entry pays a 3-pip ($0.30) spread. News-window skips are NOT applied (no calendar here).
 * R is NET of swap: $0.25/oz for each broker rollover held (Wednesday ×3), as scripts/export-equity-curves.ts.
 * Drawdown and losing streaks are counted in the order trades CLOSE, so trades open at the same time lose together.
 *   npx tsx scripts/gold-trade-log.ts  → ../xau-trade-log.csv
 */
import { readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { alignClosed } from "../src/lib/bot/backtest";
import { atrSeries, type Candle } from "../src/lib/analysis/indicators";
import { scoreSeries } from "../src/lib/bot/strategy";
import { SESSION_RULES, type SessionRule } from "../src/lib/setup/sessionRules";

const M15 = 15 * 6e4, H = 36e5, DAY = 864e5, HOLE = 4 * DAY, SPREAD = 0.3, FLOOR = 0.2, PIP = 0.1;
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
const hourOf = (d: Date) => d.getUTCHours() + d.getUTCMinutes() / 60;
const dayKey = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const SWAP = 0.25; // $/oz per night, both directions
const lastSun = (y: number, m: number) => { const d = new Date(Date.UTC(y, m + 1, 0, 1)); d.setUTCDate(d.getUTCDate() - d.getUTCDay()); return d.getTime(); };
const rolloverOf = (d0: number) => { const y = new Date(d0).getUTCFullYear(), noon = d0 + 12 * H; return d0 + (noon >= lastSun(y, 2) && noon < lastSun(y, 9) ? 21 : 22) * H; };
function swapNights(entryT: number, end: number) {
  let n = 0;
  for (let d0 = Math.floor(entryT / DAY) * DAY; d0 < end; d0 += DAY) { const r = rolloverOf(d0); if (r > entryT && r < end) n += new Date(d0).getUTCDay() === 3 ? 3 : 1; }
  return n;
}
console.assert(swapNights(Date.UTC(2026, 0, 6, 10), Date.UTC(2026, 0, 6, 15)) === 0 && swapNights(Date.UTC(2026, 0, 7, 10), Date.UTC(2026, 0, 8, 10)) === 3, "swapNights");
const ts = (ms: number) => new Date(ms).toISOString().slice(0, 16).replace("T", " ");

// Last COMPLETED daily / 4h bar for each 15m bar (trailing levels only use finished bars, as the Turtle script does).
const lastDone = (src: Candle[], step: number) => { const out: number[] = []; let k = -1; for (const x of t) { while (k + 1 < src.length && src[k + 1].time.getTime() + step <= x) k++; out.push(k); } return out; };
const dDone = lastDone(d1, DAY), hDone = lastDone(h4, 4 * H);
type Trail = { kind: "day" | "h4"; n: number } | { kind: "atr"; k: number } | { kind: "ladder"; step: number; lag: number };
/** Long: lowest low of the last n completed bars (short: highest high); or extreme since entry ∓ k × daily ATR at entry. */
function trailLevel(tr: Trail, j: number, side: number, ext: number, atr: number, entry = NaN, risk = NaN): number {
  if (tr.kind === "atr") return ext - side * tr.k * atr;
  if (tr.kind === "ladder") { // every `step` R the price has reached, lock the profit `lag` R behind it (never below breakeven)
    const best = Math.floor((side * (ext - entry)) / risk / tr.step + 1e-9) * tr.step, lock = best - tr.lag;
    return best >= tr.lag && lock >= 0 ? entry + side * lock * risk : NaN;
  }
  const src = tr.kind === "day" ? d1 : h4, k = (tr.kind === "day" ? dDone : hDone)[j];
  if (k - tr.n + 1 < 0) return NaN;
  let v = side > 0 ? Infinity : -Infinity;
  for (let q = k - tr.n + 1; q <= k; q++) v = side > 0 ? Math.min(v, src[q].low) : Math.max(v, src[q].high);
  return v;
}

type Exit = { px: number; at: number; why: "TP" | "SL" | "BE" | "Trail" | "Цаг дууссан" };
/** Variant: timed = close at the session's time exit; be = move SL to entry once price reaches +be R (0 = never). */
type Variant = { key: string; label: string; timed: boolean; be: number; tp?: boolean; trail?: Trail; fri?: boolean };
const VARIANTS: Variant[] = [
  { key: "now", label: "Одоогийн (цагаар хаана)", timed: true, be: 0 },
  { key: "tpsl", label: "Зөвхөн TP/SL (цаг хаахгүй)", timed: false, be: 0 },
  { key: "tpsl-be1", label: "TP/SL + BE @ +1R", timed: false, be: 1 },
  { key: "tpsl-be1-fri", label: "TP/SL + BE @ +1R, баасан 20:00 UTC-д хаана", timed: false, be: 1, fri: true },
  { key: "tpsl-be15", label: "TP/SL + BE @ +1.5R", timed: false, be: 1.5 },
  { key: "now-be1", label: "Цагаар хаана + BE @ +1R", timed: true, be: 1 },
  // trailing stop, Turtle style: no TP, the stop only follows the price
  { key: "turtle10", label: "TP-гүй, Turtle trail: сүүлийн 10 өдрийн low/high", timed: false, be: 0, tp: false, trail: { kind: "day", n: 10 } },
  { key: "day5", label: "TP-гүй, trail: сүүлийн 5 өдөр", timed: false, be: 0, tp: false, trail: { kind: "day", n: 5 } },
  { key: "day2", label: "TP-гүй, trail: сүүлийн 2 өдөр", timed: false, be: 0, tp: false, trail: { kind: "day", n: 2 } },
  { key: "h4-6", label: "TP-гүй, trail: сүүлийн 6 ширхэг 4H лаа", timed: false, be: 0, tp: false, trail: { kind: "h4", n: 6 } },
  { key: "h4-3", label: "TP-гүй, trail: сүүлийн 3 ширхэг 4H лаа", timed: false, be: 0, tp: false, trail: { kind: "h4", n: 3 } },
  { key: "atr2", label: "TP-гүй, trail: оргилоос 2 × өдрийн ATR", timed: false, be: 0, tp: false, trail: { kind: "atr", k: 2 } },
  { key: "atr1", label: "TP-гүй, trail: оргилоос 1 × өдрийн ATR", timed: false, be: 0, tp: false, trail: { kind: "atr", k: 1 } },
  { key: "atr1-be1", label: "TP-гүй, BE @ +1R, дараа нь оргилоос 1 × ATR", timed: false, be: 1, tp: false, trail: { kind: "atr", k: 1 } },
  { key: "tp-atr1", label: "TP хэвээр + оргилоос 1 × ATR trail", timed: false, be: 0, tp: true, trail: { kind: "atr", k: 1 } },
  // SL pushed step by step behind the price (ladder), TP kept
  { key: "lad1", label: "TP + шат: +1R → BE, +2R → +1R ...", timed: false, be: 0, tp: true, trail: { kind: "ladder", step: 1, lag: 1 } },
  { key: "lad05", label: "TP + шат 0.5R: +1R → BE, +1.5R → +0.5R ...", timed: false, be: 0, tp: true, trail: { kind: "ladder", step: 0.5, lag: 1 } },
  { key: "lad05t", label: "TP + шат 0.5R (ойр): +0.5R → BE, +1R → +0.5R ...", timed: false, be: 0, tp: true, trail: { kind: "ladder", step: 0.5, lag: 0.5 } },
  { key: "lad1-notp", label: "TP-гүй + шат 1R: +1R → BE, +2R → +1R ...", timed: false, be: 0, tp: false, trail: { kind: "ladder", step: 1, lag: 1 } },
  { key: "lad1-l2", label: "TP + шат: +2R → BE, +3R → +1R (Ази), NY: +2R → BE", timed: false, be: 0, tp: true, trail: { kind: "ladder", step: 1, lag: 2 } },
  { key: "tp-be1-h4-3", label: "TP хэвээр + BE @ +1R + 3 ширхэг 4H trail", timed: false, be: 1, tp: true, trail: { kind: "h4", n: 3 } },
];
/**
 * Stop is checked before target inside a bar (the worse case); a gap through the stop fills at the open.
 * BE is armed by a bar's extreme and only protects from the NEXT bar (inside one bar the order of high/low is unknown).
 */
function walk(j0: number, side: number, entry: number, stop0: number, target: number, risk: number, exitAt: number, be: number, trail?: Trail, atr = NaN): Exit | null {
  let stop = stop0, moved = false, trailed = false, ext = entry;
  for (let j = j0; j < m15.length; j++) {
    const c = m15[j];
    if (j > j0 && t[j] - t[j - 1] > HOLE) return null;
    if (t[j] >= exitAt) return { px: c.open, at: t[j], why: "Цаг дууссан" };
    if (trail) { // a level from finished bars, so it applies to this whole bar; it only ever tightens
      const lv = trailLevel(trail, j, side, ext, atr, entry, risk);
      if (side * (lv - stop) > 0) { stop = lv; trailed = true; }
    }
    if (side > 0 ? c.low <= stop : c.high >= stop) return { px: side > 0 ? Math.min(stop, c.open) : Math.max(stop, c.open), at: t[j] + M15, why: trailed ? "Trail" : moved ? "BE" : "SL" };
    if (side > 0 ? c.high >= target : c.low <= target) return { px: target, at: t[j] + M15, why: "TP" };
    if (be && !moved && side * ((side > 0 ? c.high : c.low) - entry) >= be * risk) { if (side * (entry - stop) > 0) stop = entry; moved = true; }
    ext = side > 0 ? Math.max(ext, c.high) : Math.min(ext, c.low); // the ATR trail uses this from the next bar on
  }
  return null;
}

const NAME: Record<string, string> = { "asian-breakout": "Ази", "ny-open-breakout": "NY нээлт", "ny-late-breakout": "NY орой" };
type Row = { at: number; end: number; cells: (string | number)[]; pips: number; r: number; why: string; rule: string; year: number };
const rows: Row[] = [];
function run(rule: SessionRule, v: Variant) {
  let day = "", hi = -Infinity, lo = Infinity, n = 0, done = false;
  for (let i = 0; i < m15.length - 1; i++) {
    const b = m15[i], k = dayKey(t[i]);
    if (k !== day) { day = k; hi = -Infinity; lo = Infinity; n = 0; done = false; }
    const h = hourOf(b.time);
    if (h >= rule.rangeFrom && h < rule.rangeTo) { hi = Math.max(hi, b.high); lo = Math.min(lo, b.low); n++; continue; }
    if (done || h < rule.rangeTo || h >= rule.entryTo || n < rule.minBars) continue;
    const side = b.close > hi ? 1 : b.close < lo ? -1 : 0;
    if (!side) continue;
    const d = daily[i], f = four[i];
    if (sgn(d) !== side || sgn(f) !== side) continue;
    done = true; // the first trend-agreeing breakout decides the day
    const mid = (hi + lo) / 2;
    if (!(Math.abs(b.close - mid) >= rule.minStopAtr * atrD[i])) continue;
    if (rule.minDailyScore && Math.abs(d!) < rule.minDailyScore) continue;
    const nx = m15[i + 1];
    if (side * (nx.open - mid) <= 0) continue;
    const d0 = Date.parse(`${k}T00:00:00Z`), fri = new Date(d0).getUTCDay() === 5;
    const friEnd = d0 + ((5 - new Date(d0).getUTCDay() + 7) % 7) * DAY + 20 * H; // this week's Friday 20:00 UTC
    const exitAt = !v.timed ? (v.fri ? friEnd : Infinity) : rule.exit === "same20" || fri ? d0 + 20 * H : d0 + 31 * H;
    const entry = nx.open + side * SPREAD, risk = side * (entry - mid);
    if (!(risk > FLOOR)) continue;
    const tp = entry + side * rule.rr * risk, ex = walk(i + 1, side, entry, mid, v.tp === false ? side * Infinity : tp, risk, exitAt, v.be, v.trail, atrD[i]);
    if (!ex) continue;
    const nights = swapNights(t[i + 1], ex.at), pips = (side * (ex.px - entry)) / PIP, r = (side * (ex.px - entry) - SWAP * nights) / risk;
    rows.push({
      at: t[i + 1], end: ex.at, pips, r, why: ex.why, rule: rule.id, year: new Date(t[i + 1]).getUTCFullYear(),
      cells: [ts(t[i + 1]), NAME[rule.id], side > 0 ? "BUY" : "SELL", hi.toFixed(2), lo.toFixed(2), entry.toFixed(2), mid.toFixed(2), v.tp === false ? "-" : tp.toFixed(2),
        (risk / PIP).toFixed(0), v.tp === false ? "-" : ((rule.rr * risk) / PIP).toFixed(0), v.tp === false ? "-" : `1:${rule.rr}`, ts(ex.at), ex.px.toFixed(2), ex.why, pips.toFixed(0), nights, (-SWAP * nights / PIP).toFixed(1), r.toFixed(2)],
    });
  }
}
const byVariant = new Map<string, Row[]>();
for (const v of VARIANTS) { rows.length = 0; for (const r of SESSION_RULES) run(r, v); byVariant.set(v.key, [...rows].sort((a, b) => a.at - b.at)); }
const PICK = process.argv[2] ?? "tpsl-be1";
rows.length = 0; rows.push(...byVariant.get(PICK)!);

// self-check: a TP trade must make exactly RR × its risk in pips, an SL trade at most −1R
for (const x of rows) {
  if (x.why === "TP") console.assert(x.r <= Number(String(x.cells[10]).slice(2)) + 1e-6 && Math.abs(x.pips - Number(x.cells[9])) < 2, "TP ≠ RR", x.cells);
  if (x.why === "SL") console.assert(x.r <= -1 + 1e-6, "SL better than −1R", x.cells);
}

const head = ["#", "Орсон цаг (UTC)", "Сешн", "Чиглэл", "Хүрээ дээд", "Хүрээ доод", "Entry", "SL", "TP", "SL зай (pips)", "TP зай (pips)", "RR", "Гарсан цаг (UTC)", "Гарсан үнэ", "Үр дүн", "Ашиг/алдагдал (pips)", "Своп шөнө", "Своп (pips)", "R (своптой)", "Нийт pips", "Нийт R"];
let cp = 0, cr = 0;
const lines = rows.map((x, i) => { cp += x.pips; cr += x.r; return [i + 1, ...x.cells, cp.toFixed(0), cr.toFixed(2)].join(","); });
writeFileSync(path.join("..", `xau-trade-log-${PICK}.csv`), "﻿" + [head.join(","), ...lines].join("\r\n") + "\r\n");

// summary
const sum = (q: Row[]) => {
  const w = q.filter((x) => x.r > 0), l = q.filter((x) => x.r <= 0), gp = w.reduce((s, x) => s + x.pips, 0), lp = -l.reduce((s, x) => s + x.pips, 0);
  return `${String(q.length).padStart(4)} арилжаа  TP ${String(q.filter((x) => x.why === "TP").length).padStart(3)}  SL ${String(q.filter((x) => x.why === "SL").length).padStart(3)}  BE ${String(q.filter((x) => x.why === "BE").length).padStart(3)}  trail ${String(q.filter((x) => x.why === "Trail").length).padStart(3)}  цаг ${String(q.filter((x) => x.why === "Цаг дууссан").length).padStart(3)}  хожил ${((100 * w.length) / Math.max(1, q.length)).toFixed(0).padStart(3)}%  ` +
    `дундаж хожил ${(gp / Math.max(1, w.length)).toFixed(0).padStart(4)} pips  дундаж алдагдал ${(-lp / Math.max(1, l.length)).toFixed(0).padStart(5)} pips  ` +
    `нийт ${((gp - lp) >= 0 ? "+" : "") + (gp - lp).toFixed(0)} pips  ${(q.reduce((s, x) => s + x.r, 0) >= 0 ? "+" : "") + q.reduce((s, x) => s + x.r, 0).toFixed(1)}R  PF ${(gp / lp).toFixed(2)}`;
};
console.log(`M15 ${dayKey(t[0])} → ${dayKey(t.at(-1)!)}`);
for (const v of VARIANTS) {
  const q = byVariant.get(v.key)!, ys = [...new Set(q.map((x) => x.year))];
  console.log(`
== ${v.label}
   БҮГД ${sum(q)}  · своп нийт ${q.reduce((s, x) => s + Number(x.cells[16]) * SWAP / (Math.abs(Number(x.cells[5]) - Number(x.cells[6]))), 0).toFixed(1)}R`);
  console.log("   жилээр R: " + ys.map((y) => `${y} ${((s) => (s >= 0 ? "+" : "") + s.toFixed(1))(q.filter((x) => x.year === y).reduce((s, x) => s + x.r, 0))}`).join(" · "));
  let pk = 0, c = 0, dd = 0, run = 0, st = 0; for (const x of [...q].sort((a, b) => a.end - b.end)) { c += x.r; pk = Math.max(pk, c); dd = Math.max(dd, pk - c); run = x.r < 0 ? run + 1 : 0; st = Math.max(st, run); }
  const is = q.filter((x) => x.year < 2023).reduce((s, x) => s + x.r, 0), oos = q.filter((x) => x.year >= 2023).reduce((s, x) => s + x.r, 0);
  const big = [...q].sort((a, b) => b.r - a.r).slice(0, 3).map((x) => x.r.toFixed(1)).join(", ");
  const ends = q.map((x) => Date.parse(String(x.cells[11]).replace(" ", "T") + ":00Z")), hold = q.map((x, i) => (ends[i] - x.at) / DAY);
  let conc = 0; q.forEach((x) => { conc = Math.max(conc, q.filter((y, k) => y.at <= x.at && ends[k] > x.at).length); });
  const side = (d: string) => q.filter((x) => x.cells[2] === d).reduce((s, x) => s + x.r, 0), top10 = [...q].sort((a, b) => b.r - a.r).slice(0, 10).reduce((s, x) => s + x.r, 0);
  console.log(`   дундаж барих ${(hold.reduce((a, b) => a + b, 0) / q.length).toFixed(1)} өдөр · хамгийн урт ${Math.max(...hold).toFixed(0)} өдөр · нэг зэрэг нээлттэй хамгийн ихдээ ${conc} · BUY ${side("BUY").toFixed(0)}R SELL ${side("SELL").toFixed(0)}R · шилдэг 10 арилжааг хасвал ${(q.reduce((s, x) => s + x.r, 0) - top10).toFixed(0)}R`);
  console.log(`   хамгийн их уналт ${dd.toFixed(1)}R · дараалсан алдагдал ${st} · 2019–22 ${is.toFixed(1)}R · 2023→ ${oos.toFixed(1)}R · хамгийн том 3: ${big}R`);
}
console.log(`
######## CSV = ${PICK}`);
console.log(`БҮГД     ${sum(rows)}`);
for (const r of SESSION_RULES) console.log(`${NAME[r.id].padEnd(8)} ${sum(rows.filter((x) => x.rule === r.id))}`);
for (const y of [...new Set(rows.map((x) => x.year))]) console.log(`${y}     ${sum(rows.filter((x) => x.year === y))}`);
const last = rows.slice(-15);
console.log("\nСүүлийн 15 арилжаа:\n" + head.slice(1, 20).join(" | "));
for (const x of last) console.log(x.cells.join(" | "));
