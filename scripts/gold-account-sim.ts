/**
 * $ account replay of the trade lists written by scripts/gold-trade-log.ts (../xau-trade-log-<variant>.csv).
 * Risk = % of the CLOSED balance at entry (open trades are not marked to market). Gold: 0.01 lot = 1 oz, so a $1 move = $1.
 * Lots round DOWN to 0.01; below 0.01 the trade takes 0.01 only if that risks ≤ 2.5× the chosen risk (the robot's
 * small-account guard), else it is skipped. Swap $0.25/oz per night held (CSV column), no commission, no margin limit.
 *   npx tsx scripts/gold-account-sim.ts
 */
import { readFileSync } from "node:fs";

const START = Number(process.argv[2] ?? 200); // npx tsx scripts/gold-account-sim.ts 100000
const t = (s: string) => Date.parse(s.replace(" ", "T") + ":00Z");
type T = { at: number; end: number; side: number; entry: number; sl: number; exit: number; nights: number; year: string };
function load(key: string): T[] {
  return readFileSync(`../xau-trade-log-${key}.csv`, "utf8").replace(/^﻿/, "").trim().split(/\r?\n/).slice(1).map((l) => {
    const c = l.split(",");
    return { at: t(c[1]), end: t(c[12]), side: c[3] === "BUY" ? 1 : -1, entry: +c[6], sl: +c[7], exit: +c[13], nights: +c[16], year: c[1].slice(0, 4) };
  });
}
/** Lots for this trade, or 0 to skip. per001 = dollars lost at the SL on 0.01 lot. */
function lotsFor(bal: number, pct: number, per001: number) {
  const riskUsd = (bal * pct) / 100, lots = Math.floor(riskUsd / per001 + 1e-9) / 100;
  if (lots >= 0.01) return lots;
  return per001 <= 2.5 * riskUsd && bal > per001 ? 0.01 : 0;
}
console.assert(lotsFor(200, 25, 5) === 0.1 && lotsFor(200, 1, 30) === 0, "lot math");

function sim(key: string, pct: number) {
  const open: { end: number; pnl: number }[] = [], years: string[] = [];
  let bal = START, pk = START, dd = 0, low = START, skipped = 0, n = 0, yr = "", y0 = START, ypk = START, ydd = 0;
  const settle = (tm: number) => {
    open.sort((a, b) => a.end - b.end);
    while (open.length && open[0].end <= tm) {
      bal += open.shift()!.pnl;
      pk = Math.max(pk, bal); dd = Math.max(dd, (100 * (pk - bal)) / pk); low = Math.min(low, bal);
      ypk = Math.max(ypk, bal); ydd = Math.max(ydd, (100 * (ypk - bal)) / ypk);
    }
  };
  for (const x of load(key)) {
    settle(x.at);
    if (x.year !== yr) { if (yr) years.push(`${yr} $${y0.toFixed(0)}→$${bal.toFixed(0)} (уналт ${ydd.toFixed(0)}%)`); yr = x.year; y0 = bal; ypk = bal; ydd = 0; }
    const lots = lotsFor(bal, pct, Math.abs(x.entry - x.sl));
    if (!lots) { skipped++; continue; }
    n++;
    open.push({ end: x.end, pnl: lots * 100 * (x.side * (x.exit - x.entry) - 0.25 * x.nights) });
  }
  settle(Infinity);
  years.push(`${yr} $${y0.toFixed(0)}→$${bal.toFixed(0)} (уналт ${ydd.toFixed(0)}%)`);
  return { bal, dd, low, skipped, n, years };
}

for (const [key, label] of [["now", "Хуучин (цагаар хаана)"], ["tpsl-be1", "Шинэ: TP/SL + BE @ +1R"]]) {
  console.log(`\n== ${label}`);
  for (const pct of [1, 2, 5, 10, 25]) {
    const r = sim(key, pct);
    console.log(`  ${String(pct).padStart(2)}%: $${START} → $${r.bal.toFixed(0).padStart(10)} · их уналт ${r.dd.toFixed(0).padStart(3)}% · хамгийн бага $${r.low.toFixed(0)} · арилжаа ${r.n}, алгассан ${r.skipped}`);
    if (pct === 25) console.log("      " + r.years.join("\n      "));
  }
}
