# Research rules (gold, XAUUSD)

Every new setup goes through the quant lab: `npx tsx scripts/lab/run.ts <id|all>` (code in `scripts/lab/`, reports in
`scripts/lab/reports/`, memory in `scripts/lab/ledger.json`, table: `npx tsx scripts/lab/ledger.ts`). The lab enforces
the rules below; a result that broke one does not count.

1. **One hypothesis.** One sentence, written in `scripts/lab/hypotheses/<id>.ts` before the code. That file is the
   definition and is hashed.
2. **Costs.** Every trade pays a $0.30 spread plus $0.05 slippage in and $0.05 out ($0.40, charged as cost / risk in R).
   Every report also shows the result at a $0.50 spread ($0.60 a trade). The critic doubles the costs.
3. **Entry.** At the next bar's open, or at the signal bar's close when that is how the method trades live (the
   🧪 experimental methods). Stop checked before target inside a bar; a bar opening past the stop fills at its open.
   Flat at the rule's time exit. One open trade per method.
4. **No look-ahead.** Only closed bars: a 15-minute signal reads closed 15-minute bars and the last CLOSED daily and
   4-hour bars (`alignClosed`). Levels (yesterday's high, last week's low, ranges) come from finished bars only. The
   critic re-runs every hypothesis with the higher-timeframe inputs one bar older; a collapse to a quarter or less of an
   edge of at least 0.05R is a fatal red flag.
5. **Data split** (broker M15, MT5 export, 2019 →):
   - in-sample 2019-01-01 → 2022-12-31: the only data parameters are chosen on;
   - out-of-sample 2023-01-01 → 2025-06-30: judged, never tuned on;
   - final hold-out 2025-07-01 → end: opened **once per hypothesis**, only in the final verdict, only for a candidate
     that has already met every other part of the pass bar. Never while tuning.
6. **At most 3 tuned parameters**, each over a small grid written in the hypothesis file and recorded in the report and
   the ledger. The best cell is chosen on in-sample expectancy (average R), never win rate, from cells with at least 50
   in-sample trades. If a one-step neighbour of the chosen cell is not positive in-sample, the parameters are FRAGILE.
7. **At least 150 trades** in-sample + out-of-sample. Fewer is fatal: there is nothing to judge.
8. **Judge by expectancy and payoff**, not win rate.
9. **No silent re-tuning.** A hypothesis whose file has not changed is not re-run (`--force` overrides and is recorded).
   Changing a hypothesis after seeing its result is a new hypothesis and is recorded as such; if its final hold-out was
   opened before, the report says the hold-out is no longer untouched.

## The pass bar

- **PASS** — all of: out-of-sample expectancy > 0.05R at a $0.50 spread; out-of-sample profit factor ≥ 1.2; p ≤ 0.05
  against 1,000 random-entry replications (same count, same hours, random day and side, same risk and target);
  no fatal red flag and at most 1 minor one; Monte Carlo P(total R < 0 after 100 trades) < 25%; then, and only then,
  a positive final hold-out.
- **WATCH** — positive out of sample but exactly one miss (each minor red flag past the second counts as one more miss).
  Eligible only as a 🧪 experimental method at ×0.5 size, on paper/forward test.
- **KILL** — everything else, and anything with a fatal red flag (fake-90% pattern, under 150 trades, a loss beyond
  1.5R before costs, look-ahead suspicion).

Red flags, the critic's checks, the 10,000-run Monte Carlo and the autopsy wording are in `scripts/lab/lib.ts`.
A method that is KILLed is retired (`retired` on its rule in `src/lib/setup/expRules.ts`). A live method is also
retired when its live drawdown passes its Monte Carlo 95th-percentile drawdown (`mcDdR` in `src/lib/methods.ts`).
