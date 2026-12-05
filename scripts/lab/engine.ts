/**
 * Quant lab, the candle part: the broker's candles, the context a hypothesis reads, the one fill engine every
 * hypothesis trades through (costs, entry timing, stop first inside a bar, gaps at the open, time exit), and the
 * random-entry baseline. Rules: docs/RESEARCH_RULES.md.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { load } from "../broker-data";
import { type Candle, atrSeries } from "../../src/lib/analysis/indicators";
import { alignClosed } from "../../src/lib/bot/backtest";
import { scoreSeries } from "../../src/lib/bot/strategy";
import type { AsianScores } from "../../src/lib/setup/setups";
import { EXIT_UTC, MIN_RISK, MIN_RISK_ATR } from "../../src/lib/setup/expRules";
import { BASE_COST, IS_FROM, rng, type Side, type Trade } from "./lib";
export type { Side };

export const M15 = 15 * 6e4, H = 36e5;
type Score = number | null;

export type Data = { m15: Candle[]; h4: Candle[]; d1: Candle[]; hash: string };
/** The MT5 export (scripts/broker-data.ts) and a hash of its three files, recorded with every run. */
export function loadData(): Data {
  const dir = path.join(homedir(), "AppData", "Roaming", "MetaQuotes", "Terminal", "Common", "Files");
  const h = createHash("sha256");
  for (const tf of ["m15", "h4", "d1"]) h.update(readFileSync(path.join(dir, `xau_${tf}.csv`)));
  return { m15: load("m15", "EU"), h4: load("h4", "EU"), d1: load("d1", "EU"), hash: h.digest("hex").slice(0, 16) };
}

/** A decision on bar i's close: side, the stop as a price or a distance from the fill, the target in R, the time exit. */
export type Sig = { i: number; side: Side; stop?: number; dist?: number; rr: number; exitAt: number };
export type LabTrade = Trade & { i: number; rr: number; riskAtr: number; tod: number; hold: number };
export type Ctx = {
  m15: Candle[]; daily: Score[]; h4: Score[]; atrD: number[]; scores: AsianScores;
  /** First bar from 2019-01-01 with both trend scores. */
  ready: number;
  /** "close": filled at the signal bar's close (how the experimental methods trade live); "open": the next bar's open. */
  fill: (sigs: Sig[], mode: "close" | "open") => LabTrade[];
};

/**
 * The context at a given entry delay (bars) and higher-timeframe shift (how many more closed daily / 4-hour bars old
 * the trend scores and daily ATR are: the look-ahead probe). Scores are aligned to CLOSED bars only (alignClosed).
 */
export function makeCtx(data: Data, { delay = 0, shift = 0, cost = BASE_COST } = {}): Ctx {
  const { m15, h4, d1 } = data;
  const decisions = m15.map((c) => c.time.getTime() + M15);
  const old = <T>(xs: T[]): (T | null)[] => [...new Array<null>(shift).fill(null), ...xs.slice(0, xs.length - shift)];
  const daily = alignClosed(decisions, d1, old(scoreSeries(d1)), "1day");
  const h4s = alignClosed(decisions, h4, old(scoreSeries(h4)), "4h");
  const atrD = alignClosed(decisions, d1, old(atrSeries(d1)), "1day").map((x) => x ?? NaN);
  const ready = m15.findIndex((c, i) => c.time.getTime() >= IS_FROM && daily[i] !== null && h4s[i] !== null);
  const ctx: Ctx = { m15, daily, h4: h4s, atrD, scores: { daily, h4: h4s, atrD }, ready, fill: (sigs, mode) => fill(ctx, sigs, mode, delay, cost) };
  return ctx;
}

/** Walks a filled trade from bar `start`: the stop first inside a bar (a gap past it fills at the open), then the target, else flat at the last close before `exitAt`. Null while still open at the data's end. */
function walk(m: Candle[], start: number, side: Side, price: number, risk: number, rr: number, exitAt: number): { gross: number; end: number } | null {
  const stop = price - side * risk, target = price + side * rr * risk;
  for (let j = start; j < m.length; j++) {
    const b = m[j];
    if (b.time.getTime() >= exitAt) return { gross: (side * (m[j - 1].close - price)) / risk, end: j - 1 };
    if (side > 0 ? b.low <= stop : b.high >= stop) return { gross: (side * ((side > 0 ? Math.min(stop, b.open) : Math.max(stop, b.open)) - price)) / risk, end: j };
    if (side > 0 ? b.high >= target : b.low <= target) return { gross: rr, end: j };
  }
  return null;
}

/** One position at a time; a fill more than 2 hours after the signal (market closed between) is dropped. */
function fill(ctx: Ctx, sigs: Sig[], mode: "close" | "open", delay: number, cost: number): LabTrade[] {
  const m = ctx.m15, out: LabTrade[] = [];
  let busy = -1;
  for (const s of [...sigs].sort((a, b) => a.i - b.i)) {
    if (s.i < ctx.ready) continue;
    const atClose = mode === "close" && delay === 0;
    const k = atClose ? s.i : s.i + delay + (mode === "open" ? 1 : 0);
    if (k >= m.length || k <= busy || m[k].time.getTime() - m[s.i].time.getTime() > 2 * H) continue;
    const price = atClose ? m[k].close : m[k].open, at = atClose ? m[k].time.getTime() + M15 : m[k].time.getTime();
    const risk = s.dist ?? s.side * (price - s.stop!);
    if (at >= s.exitAt || !(risk > 0)) continue;
    const w = walk(m, atClose ? k + 1 : k, s.side, price, risk, s.rr, s.exitAt);
    if (!w) continue;
    busy = w.end;
    const t0 = m[s.i].time.getTime();
    out.push({ at, side: s.side, risk, gross: w.gross, r: w.gross - cost / risk, i: s.i, rr: s.rr, riskAtr: risk / ctx.atrD[s.i], tod: t0 % 864e5, hold: s.exitAt - t0 });
  }
  return out;
}

export const hourOf = (b: Candle) => b.time.getUTCHours() + b.time.getUTCMinutes() / 60;
export const dayOf = (b: Candle) => b.time.toISOString().slice(0, 10);
export const sgn = (x: Score | undefined) => (x === null || x === undefined ? 0 : Math.sign(x));

export type ExpSig = { i: number; side: Side; stop: number; rr: number };
/**
 * The experimental methods' frame (src/lib/setup/expRules.ts expTrades), so a hypothesis written this way can be
 * promoted as it is: signal bars starting in [from, to) UTC hours and closing before 20:00 UTC, a stop of more than
 * $0.20 and at least 0.05 daily ATR from the signal close, flat at 20:00 UTC that day. News windows are not skipped
 * (the export has no release times), as in scripts/exp-methods-check.ts.
 */
export function expShape(ctx: Ctx, sigs: ExpSig[], from: number, to: number): Sig[] {
  const out: Sig[] = [];
  for (const s of sigs) {
    const b = ctx.m15[s.i], h = hourOf(b), exitAt = Date.parse(`${dayOf(b)}T00:00:00Z`) + EXIT_UTC * H;
    const risk = s.side * (b.close - s.stop);
    if (h < from || h >= to || b.time.getTime() + M15 >= exitAt || !(risk > MIN_RISK) || !(risk >= MIN_RISK_ATR * ctx.atrD[s.i])) continue;
    out.push({ ...s, exitAt });
  }
  return out;
}

/**
 * The random-entry baseline: `reps` replications of the real trades, each moved to a random weekday of the same
 * segment at the same time of day, with a random side, the same risk in daily ATR, the same target in R and the same
 * time to the exit, filled at that bar's close and charged the same costs. Returns each replication's mean R.
 */
export function nullMeans(ctx: Ctx, trades: LabTrade[], from: number, to: number, { reps = 1000, seed = 7, cost = BASE_COST } = {}): number[] {
  const m = ctx.m15, at = new Map<number, number>(), days: number[] = [];
  for (let i = Math.max(0, ctx.ready); i < m.length; i++) {
    const t = m[i].time.getTime();
    if (t < from || t >= to) continue;
    at.set(t, i);
    const d = t - (t % 864e5);
    if (days.at(-1) !== d) days.push(d);
  }
  const rand = rng(seed), out: number[] = [];
  for (let k = 0; k < reps; k++) {
    let s = 0, n = 0;
    for (const tr of trades) {
      for (let tries = 0; tries < 20; tries++) {
        const d = days[Math.floor(rand() * days.length)], j = at.get(d + tr.tod), atr = j === undefined ? NaN : ctx.atrD[j];
        if (j === undefined || !(atr > 0)) continue;
        const side: Side = rand() < 0.5 ? 1 : -1, risk = tr.riskAtr * atr;
        if (!(risk > 0)) break;
        const w = walk(m, j + 1, side, m[j].close, risk, tr.rr, m[j].time.getTime() + tr.hold);
        if (w) { s += w.gross - cost / risk; n++; }
        break;
      }
    }
    out.push(n ? s / n : 0);
  }
  return out;
}

export type Params = Record<string, number | string>;
/** A hypothesis: one sentence, a small grid (at most 3 parameters), and the trades it takes at given parameters. */
export type Hypothesis = { id: string; hypothesis: string; grid: Record<string, readonly (number | string)[]>; trades: (ctx: Ctx, p: Params) => LabTrade[] };
