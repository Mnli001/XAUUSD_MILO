/**
 * The quant lab pipeline for one hypothesis or all (docs/RESEARCH_RULES.md): in-sample parameter choice by
 * expectancy with a plateau check, metrics per segment, the critic, 10,000 Monte Carlo runs, red flags, the verdict
 * (the final hold-out is opened only for a PASS candidate), an autopsy, a report and a ledger entry. An id whose
 * definition (hypotheses/<id>.ts) is unchanged since a recorded run is refused unless --force.
 *   npx tsx scripts/lab/run.ts <id|all> [--force]
 * --dry prints the verdicts without writing anything and keeps the final hold-out sealed (for checking the code).
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { type Ctx, type Hypothesis, type LabTrade, loadData, M15, makeCtx, nullMeans, type Params } from "./engine";
import { FINAL_FROM, IS_FROM, judge, type LabResult, type LedgerEntry, ledgerRefusal, type Metrics, OOS_FROM, weekdays } from "./lib";
import { HYPOTHESES } from "./hypotheses";

const DIR = path.resolve("scripts/lab"), LEDGER = path.join(DIR, "ledger.json");
export const readLedger = (): LedgerEntry[] => (existsSync(LEDGER) ? JSON.parse(readFileSync(LEDGER, "utf8")) : []);
const MIN_IS_TRADES = 50; // a grid cell with fewer in-sample trades is not eligible to be chosen

const combos = (grid: Hypothesis["grid"]): Params[] =>
  Object.entries(grid).reduce<Params[]>((acc, [k, vs]) => acc.flatMap((p) => vs.map((v) => ({ ...p, [k]: v }))), [{}]);
const avg = (ts: readonly LabTrade[]) => (ts.length ? ts.reduce((a, t) => a + t.r, 0) / ts.length : 0);
const seg = (ts: LabTrade[], a: number, b: number) => ts.filter((t) => t.at >= a && t.at < b);
const same = (a: Params, b: Params) => Object.keys(a).every((k) => a[k] === b[k]);

type Selection = { best: Params; rows: { params: Params; n: number; exp: number }[]; neighbours: { params: Params; exp: number }[]; fragile: boolean };
/** The grid cell with the best in-sample average R; FRAGILE when a one-step neighbour in any parameter is not positive. */
function select(h: Hypothesis, ctx: Ctx, t0: number): Selection {
  const rows = combos(h.grid).map((params) => { const is = seg(h.trades(ctx, params), t0, OOS_FROM); return { params, n: is.length, exp: +avg(is).toFixed(4) }; });
  const pool = rows.some((r) => r.n >= MIN_IS_TRADES) ? rows.filter((r) => r.n >= MIN_IS_TRADES) : rows;
  const best = pool.reduce((a, b) => (b.exp > a.exp ? b : a)).params;
  const neighbours = Object.entries(h.grid).flatMap(([k, vs]) => {
    const j = vs.indexOf(best[k]);
    return [j - 1, j + 1].filter((x) => x >= 0 && x < vs.length).map((x) => rows.find((r) => same(r.params, { ...best, [k]: vs[x] }))!);
  }).map((r) => ({ params: r.params, exp: r.exp }));
  return { best, rows, neighbours, fragile: neighbours.some((r) => r.exp <= 0) };
}

const fmt = (m: Metrics | null) => (m ? `| ${m.n} | ${m.perDay} | ${m.winPct}% | ${m.avgWin} | ${m.avgLoss} | ${m.payoff ?? "—"} | ${m.exp} | ${m.pf ?? "—"} | ${m.totalR} | ${m.maxDd} | ${m.streak} | ${m.t} | ${m.exp50} / ${m.total50} |` : "| sealed |" + " |".repeat(12));
function markdown(h: Hypothesis, sel: Selection, r: LabResult, meta: { defHash: string; dataHash: string; from: string; to: string; at: string; finalSeenBefore: boolean }): string {
  const p = (x: Params) => Object.entries(x).map(([k, v]) => `${k}=${v}`).join(", ") || "(deployed, no grid)";
  return [
    `# ${h.id}: ${r.verdict}`, "", `**Hypothesis.** ${h.hypothesis}`, "",
    `Data ${meta.from} → ${meta.to} (hash ${meta.dataHash}), definition ${meta.defHash}, run ${meta.at}. In-sample 2019-01-01 → 2022-12-31, out-of-sample 2023-01-01 → 2025-06-30, final hold-out 2025-07-01 → end${r.final ? " (opened once, this run)" : " (sealed: opened only for a PASS candidate)"}.${meta.finalSeenBefore ? " **The final hold-out was opened by an earlier run of this id: its result here is not untouched.**" : ""}`,
    "", `## Parameters`, `Chosen on in-sample average R: **${p(sel.best)}**${sel.fragile ? " — **FRAGILE**" : ""}.`, "",
    "| params | IS n | IS avg R |", "|---|---|---|", ...sel.rows.map((x) => `| ${p(x.params)} | ${x.n} | ${x.exp} |`), "",
    `Neighbours: ${sel.neighbours.map((x) => `${p(x.params)} → ${x.exp}`).join("; ") || "none (single cell)"}.`, "",
    `## Metrics (R after $0.30 spread + slippage; last column at $0.50 spread: avg / total)`,
    "| segment | n | /day | win | avg win | avg loss | payoff | expectancy | PF | total | max DD | losing streak | t | $0.50 |", "|---|---|---|---|---|---|---|---|---|---|---|---|---|---|",
    `| in-sample ${fmt(r.is)}`, `| out-of-sample ${fmt(r.oos)}`, `| final hold-out ${fmt(r.final)}`, "",
    `Per year (IS + OOS, R): ${Object.entries(r.years).map(([y, v]) => `${y} ${v}`).join(" · ")}. Long ${r.sides.long.n} trades ${r.sides.long.exp}R avg · short ${r.sides.short.n} trades ${r.sides.short.exp}R avg.`, "",
    `## Critic`, ...r.checks.map((c) => `- ${c.pass ? "pass" : "**FAIL**"} — ${c.name}: ${c.detail}`), "",
    `## Monte Carlo (${r.mc.runs.toLocaleString("en")} runs on the OOS trades)`,
    `- Total R after 250 trades: 5% ${r.mc.p5} · 50% ${r.mc.p50} · 95% ${r.mc.p95}`,
    `- 95th percentile max drawdown: ${r.mc.ddP95}R (bootstrap, 250 trades) · ${r.mc.ddP95Shuffled}R (the real trades reshuffled)`,
    `- P(total R < 0 after 100 trades): ${(100 * r.mc.pLoss100).toFixed(1)}%`,
    `- Risk of ruin (equity to 70% within 250 trades): ${(100 * r.mc.ruin1).toFixed(2)}% at 1% risk · ${(100 * r.mc.ruin2).toFixed(2)}% at 2% risk`, "",
    `## Red flags`, ...(r.flags.length ? r.flags.map((f) => `- **${f.name}** (${f.level}): ${f.detail}`) : ["- none"]), "",
    `## Pass bar`, ...r.criteria.map((c) => `- ${c.pass ? "met" : "**missed**"} — ${c.name}: ${c.detail}`), "",
    `## Verdict: ${r.verdict}`, ...(r.autopsy ? ["", `**Autopsy.** ${r.autopsy}`] : []), "",
  ].join("\n");
}

function main() {
  const args = process.argv.slice(2), force = args.includes("--force"), dry = args.includes("--dry"), want = args.find((a) => !a.startsWith("--")) ?? "";
  const list = want === "all" ? HYPOTHESES : HYPOTHESES.filter((h) => h.id === want);
  if (!list.length) { console.error(`usage: npx tsx scripts/lab/run.ts <${HYPOTHESES.map((h) => h.id).join("|")}|all> [--force]`); process.exit(1); }
  const ledger = readLedger();
  const todo = list.flatMap((h) => {
    const defHash = createHash("sha256").update(readFileSync(path.join(DIR, "hypotheses", `${h.id}.ts`))).digest("hex").slice(0, 16);
    const no = ledgerRefusal(ledger, h.id, defHash, force);
    if (no && !dry) { console.log(`refused — ${no}`); return []; }
    return [{ h, defHash }];
  });
  if (!todo.length) return;

  const data = loadData();
  const base = makeCtx(data), late = makeCtx(data, { delay: 1 }), probe = makeCtx(data, { shift: 1 });
  const t0 = Math.max(IS_FROM, data.m15[base.ready].time.getTime()), end = data.m15.at(-1)!.time.getTime() + M15;
  const range = { from: new Date(t0).toISOString().slice(0, 10), to: data.m15.at(-1)!.time.toISOString().slice(0, 10) };
  console.log(`broker M15 ${range.from} → ${range.to}, ${data.m15.length} bars, data ${data.hash}\n`);

  for (const { h, defHash } of todo) {
    const finalSeenBefore = ledger.some((e) => e.id === h.id && e.finalOpened);
    if (finalSeenBefore) console.log(`warning — ${h.id}: the final hold-out was opened by an earlier run; this run's final verdict is not untouched.`);
    const sel = select(h, base, t0);
    const all = h.trades(base, sel.best);
    const oos = seg(all, OOS_FROM, FINAL_FROM);
    let finalOpened = false;
    const r = judge({
      is: seg(all, t0, OOS_FROM), oos, isDays: weekdays(t0, OOS_FROM), oosDays: weekdays(OOS_FROM, FINAL_FROM),
      delayed: seg(h.trades(late, sel.best), OOS_FROM, FINAL_FROM),
      probe: avg(seg(h.trades(probe, sel.best), t0, FINAL_FROM)),
      nullMeans: nullMeans(base, oos, OOS_FROM, FINAL_FROM), fragile: sel.fragile,
      final: () => { finalOpened = true; return dry ? { trades: [], days: 1 } : { trades: seg(all, FINAL_FROM, end), days: weekdays(FINAL_FROM, end) }; },
    });
    if (dry) { console.log(`${h.id.padEnd(22)} ${finalOpened ? "PASS-candidate (final sealed)" : r.verdict} OOS n ${r.oos.n} exp ${r.oos.exp} ($0.50 ${r.oos.exp50}) PF ${r.oos.pf} p ${r.p} MC ${r.mc.pLoss100} · ${r.flags.map((f) => f.name).join("; ")} · ${JSON.stringify(sel.best)} IS ${r.is.n}/${r.is.exp}`); continue; }
    const at = new Date().toISOString();
    const meta = { defHash, dataHash: data.hash, ...range, at, finalSeenBefore };
    writeFileSync(path.join(DIR, "reports", `${h.id}.json`), JSON.stringify({ id: h.id, hypothesis: h.hypothesis, grid: h.grid, selection: sel, ...meta, result: r }, null, 2) + "\n");
    writeFileSync(path.join(DIR, "reports", `${h.id}.md`), markdown(h, sel, r, meta));
    ledger.push({
      id: h.id, hypothesis: h.hypothesis, params: sel.best, grid: h.grid, defHash, dataHash: data.hash, range, verdict: r.verdict, finalOpened, finalSeenBefore,
      metrics: { is: r.is, oos: r.oos, final: r.final, p: r.p, mc: r.mc }, flags: r.flags.map((f) => f.name), at,
    });
    writeFileSync(LEDGER, JSON.stringify(ledger, null, 2) + "\n");
    console.log(`${h.id.padEnd(22)} ${r.verdict.padEnd(5)} OOS n ${r.oos.n} (${r.oos.perDay}/day) win ${r.oos.winPct}% payoff ${r.oos.payoff} exp ${r.oos.exp}R ($0.50: ${r.oos.exp50}) PF ${r.oos.pf} p ${r.p} MC P(loss@100) ${r.mc.pLoss100} DD95 ${r.mc.ddP95}R${r.final ? ` final ${r.final.exp}R/${r.final.n}` : ""} · flags: ${r.flags.map((f) => f.name).join("; ") || "none"}`);
  }
}

main();
