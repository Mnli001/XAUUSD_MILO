/**
 * Does each live 🧪 method (src/lib/setup/expRules.ts) take the trades its lab hypothesis takes? Both read the broker's
 * candles through the lab's context (scripts/lab/engine.ts); the hypothesis runs at the parameters the ledger recorded,
 * the live rule through expTrades (no news windows: the export has no release times). Trades are matched by signal
 * bar, side, stop and target; the R may differ only where the lab fills a stop that gapped past at the bar's open.
 * A method with the quality filter (src/lib/setup/quality.ts) is checked against its "-pml" hypothesis, the live rule
 * skipping what qualitySkips turns down; the core's filter likewise against core-sessions-pml.
 * Also prints each method's out-of-sample (2023-01 → 2025-06) signals per weekday as the live rule takes them.
 *   npx tsx scripts/lab/port-check.ts
 */
import { EXP_RULES, expTrades } from "../../src/lib/setup/expRules";
import { QUALITY_ON, type QualityMethod, qualitySkips, skipKey } from "../../src/lib/setup/quality";
import { SESSION_RULES } from "../../src/lib/setup/sessionRules";
import { sessionOrders } from "../../src/lib/bot/ideas";
import { DEFAULT_PARAMS } from "../../src/lib/bot/strategy";
import { loadData, M15, makeCtx, type Sig } from "./engine";
import { HYPOTHESES } from "./hypotheses";
import { OOS_FROM, FINAL_FROM, weekdays } from "./lib";
import { readFileSync } from "node:fs";

const ledger = JSON.parse(readFileSync("scripts/lab/ledger.json", "utf8")) as { id: string; params: Record<string, number | string> }[];
const ctx = makeCtx(loadData());
let bad = 0, perDay = 0;
const filtered = (id: string): id is QualityMethod => (QUALITY_ON as readonly string[]).includes(id);
const labOf = (id: string) => { const lid = filtered(id) ? `${id}-pml` : id; return { h: HYPOTHESES.find((x) => x.id === lid), params: ledger.findLast((e) => e.id === lid)?.params }; };
{
  // The core: the lab's core trades less the live filter's skips = core-sessions-pml.
  const want = labOf("core-sessions");
  // each rule filled on its own, as hypotheses/core-sessions.ts does, so every trade knows its rule (the filter's keys name it)
  const skip = qualitySkips("core-sessions", ctx.m15, ctx.scores, []);
  const base = SESSION_RULES.flatMap((rule) => {
    const orders = sessionOrders(ctx.m15, rule, { news: [], params: { ...DEFAULT_PARAMS, maxTradesPerDay: 1 }, trend: ctx.daily, confirm: ctx.h4, atr: ctx.atrD, onNews: "skip" });
    const sigs = orders.flatMap((o, i): Sig[] => (o ? [{ i, side: o.side === "BUY" ? 1 : -1, dist: o.stopDist, rr: o.targetDist / o.stopDist, exitAt: ctx.m15[i].time.getTime() + M15 * (1 + (o.maxBars ?? 0)) }] : []));
    return ctx.fill(sigs, "open").map((t) => ({ ...t, rule: rule.id }));
  }).sort((a, b) => a.at - b.at);
  const kept = base.filter((t) => !skip.has(skipKey(t.rule, ctx.m15[t.i].time.getTime() + M15))), live = kept.map((t) => `${t.i}|${t.risk}`);
  const pd = kept.filter((t) => t.at >= OOS_FROM && t.at < FINAL_FROM).length / weekdays(OOS_FROM, FINAL_FROM);
  perDay += pd;
  const lab = want.h!.trades(ctx, want.params!).map((t) => `${t.i}|${t.risk}`);
  const ok = live.length === lab.length && live.every((i, k) => i === lab[k]);
  if (!ok) bad++;
  console.log(`${"core quality filter".padEnd(24)} lab ${String(lab.length).padStart(5)} · live ${String(live.length).padStart(5)} of ${base.length} · OOS ${pd.toFixed(2)}/weekday ${ok ? "OK" : `MISMATCH lab-only ${lab.filter((x) => !live.includes(x)).length} · live-only ${live.filter((x) => !lab.includes(x)).length}`}`);
}
for (const rule of EXP_RULES) {
  const { h, params } = labOf(rule.id);
  if (!h || !params) { console.log(`${rule.id}: no lab hypothesis or ledger entry`); bad++; continue; }
  const lab = h.trades(ctx, params);
  const skip = filtered(rule.id) ? qualitySkips(rule.id, ctx.m15, ctx.scores, []) : undefined;
  const live = expTrades(rule, ctx.m15, ctx.scores, [], Infinity, skip).filter((x) => x.i >= ctx.ready && x.end);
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
console.log(`\nthe core + all paper methods on (not the reserve): ${perDay.toFixed(2)} signals per weekday, OOS, without news windows`);
process.exit(bad ? 1 : 0);
