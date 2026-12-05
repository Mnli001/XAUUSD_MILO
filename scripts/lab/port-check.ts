/**
 * Does each live 🧪 method (src/lib/setup/expRules.ts) take the trades its lab hypothesis takes? Both read the broker's
 * candles through the lab's context (scripts/lab/engine.ts); the hypothesis runs at the parameters the ledger recorded,
 * the live rule through expTrades (no news windows: the export has no release times). Trades are matched by signal
 * bar, side, stop and target; the R may differ only where the lab fills a stop that gapped past at the bar's open.
 * Also prints each method's out-of-sample (2023-01 → 2025-06) signals per weekday as the live rule takes them.
 *   npx tsx scripts/lab/port-check.ts
 */
import { EXP_RULES, expTrades } from "../../src/lib/setup/expRules";
import { loadData, makeCtx } from "./engine";
import { HYPOTHESES } from "./hypotheses";
import { OOS_FROM, FINAL_FROM, weekdays } from "./lib";
import { readFileSync } from "node:fs";

const ledger = JSON.parse(readFileSync("scripts/lab/ledger.json", "utf8")) as { id: string; params: Record<string, number | string> }[];
const ctx = makeCtx(loadData());
let bad = 0, perDay = 0;
for (const rule of EXP_RULES) {
  const h = HYPOTHESES.find((x) => x.id === rule.id);
  const params = ledger.findLast((e) => e.id === rule.id)?.params;
  if (!h || !params) { console.log(`${rule.id}: no lab hypothesis or ledger entry`); bad++; continue; }
  const lab = h.trades(ctx, params);
  const live = expTrades(rule, ctx.m15, ctx.scores, []).filter((x) => x.i >= ctx.ready && x.end);
  const byI = new Map(live.map((x) => [x.i, x]));
  let same = 0, rDiff = 0;
  const off: string[] = [];
  for (const t of lab) {
    const x = byI.get(t.i);
    if (x && x.side === t.side && Math.abs(Math.abs(x.entry - x.stop) - t.risk) < 1e-6 && x.rr === t.rr) {
      same++;
      if (Math.abs(x.end!.r - t.gross) > 0.011) rDiff++;
    } else off.push(new Date(t.at).toISOString().slice(0, 16));
  }
  const extra = live.length - same;
  const oos = live.filter((x) => x.at.getTime() >= OOS_FROM && x.at.getTime() < FINAL_FROM).length;
  const pd = oos / weekdays(OOS_FROM, FINAL_FROM);
  if (!rule.reserve) perDay += pd;
  const ok = off.length === 0 && extra === 0;
  if (!ok) bad++;
  console.log(`${rule.id.padEnd(24)} lab ${String(lab.length).padStart(5)} · live ${String(live.length).padStart(5)} · same ${String(same).padStart(5)} · R differs (stop gap) ${rDiff} · OOS ${pd.toFixed(2)}/weekday${rule.reserve ? " (reserve)" : ""} ${ok ? "OK" : `MISMATCH lab-only ${off.length} ${off.slice(0, 3).join(" ")} · live-only ${extra}`}`);
}
console.log(`\nall paper methods on (not the reserve): ${perDay.toFixed(2)} signals per weekday, OOS, without news windows`);
process.exit(bad ? 1 : 0);
