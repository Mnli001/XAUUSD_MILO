# asian-fade-london-pml: KILL

**Hypothesis.** The asian-fade-london trades that one L2 logistic model of all 15 methods' 2019–2022 trades (the same features plus the method as a one-hot) rates likely to win, kept above its in-sample threshold, earn more per trade than all of them.

Data 2019-01-01 → 2026-11-24 (hash 695dfe74d4cb4458), definition 6ce34358bf37a3d7, run 2026-12-05T09:15:02.119Z. In-sample 2019-01-01 → 2022-12-31, out-of-sample 2023-01-01 → 2025-06-30, final hold-out 2025-07-01 → end (sealed: opened only for a PASS candidate).

## Parameters
Chosen on in-sample average R: **(deployed, no grid)**.

| params | IS n | IS avg R |
|---|---|---|
| (deployed, no grid) | 1 | 1.8975 |

Neighbours: none (single cell).

## Metrics (R after $0.30 spread + slippage; last column at $0.50 spread: avg / total)
| segment | n | /day | win | avg win | avg loss | payoff | expectancy | PF | total | max DD | losing streak | t | $0.50 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| in-sample | 1 | 0 | 100% | 1.897 | 0 | — | 1.897 | — | 1.9 | 0 | 0 | 0 | 1.846 / 1.8 |
| out-of-sample | 4 | 0.01 | 25% | 1.157 | -1.075 | 1.076 | -0.517 | 0.36 | -2.1 | 2.1 | 2 | -0.93 | -0.555 / -2.2 |
| final hold-out | sealed | | | | | | | | | | | | |

Per year (IS + OOS, R): 2022 1.9 · 2024 -2.1. Long 1 trades 1.897R avg · short 4 trades -0.517R avg.

## Critic
- **FAIL** — costs x2: OOS avg R at $0.80 a trade: -0.592
- pass — entry one bar later: OOS avg R: 1.201 (1 trades)
- **FAIL** — without the top 5% winners: OOS avg R without the best 1: -1.075
- **FAIL** — random-entry baseline: p = 0.7662 over 1000 replications (same count, same hours, random day and side)
- pass — per-year: losing years (IS + OOS): 2024
- pass — long vs short: long 1 trades 1.897R avg, short 4 trades -0.517R avg
- pass — look-ahead probe: IS + OOS avg R -0.034 → -1.049 with the inputs one more bar old

## Monte Carlo (10,000 runs on the OOS trades)
- Total R after 250 trades: 5% -154.9 · 50% -130.3 · 95% -103.6
- 95th percentile max drawdown: 155.1R (bootstrap, 250 trades) · 3.2R (the real trades reshuffled)
- P(total R < 0 after 100 trades): 100.0%
- Risk of ruin (equity to 70% within 250 trades): 100.00% at 1% risk · 100.00% at 2% risk

## Red flags
- **fewer than 150 trades** (fatal): 5 trades in IS + OOS
- **expectancy <= 0 at $0.50 spread** (criterion): OOS -0.555R
- **p-value > 0.05** (criterion): p = 0.7662
- **OOS expectancy < 50% of in-sample** (minor): IS 1.897R, OOS -0.517R
- **dies at double costs** (minor): OOS avg R at $0.80 a trade: -0.592
- **dies without the top 5% winners** (minor): OOS avg R without the best 1: -1.075

## Pass bar
- **missed** — OOS expectancy > 0.05R at $0.50 spread: -0.555R
- **missed** — OOS PF >= 1.2: PF 0.36
- **missed** — p <= 0.05: p = 0.7662
- **missed** — 0-1 minor red flags: 3 minor
- **missed** — Monte Carlo P(loss after 100 trades) < 25%: 100%

## Verdict: KILL

**Autopsy.** KILL: out of sample it lost (-0.517R a trade). Why: there are too few trades to tell an edge from luck (5 trades in IS + OOS); a realistic spread eats the whole edge (OOS -0.555R); random trades at the same hours do about as well (p = 0.7662); most of the in-sample edge did not carry into 2023–2025 (IS 1.897R, OOS -0.517R); doubling the costs makes it lose (OOS avg R at $0.80 a trade: -0.592); without its few best winners it loses (OOS avg R without the best 1: -1.075); it misses "OOS PF >= 1.2" (PF 0.36); it misses "Monte Carlo P(loss after 100 trades) < 25%" (100%). What would have to be true: the setup would have to fire at least 150 times in 2019 → mid-2025; the average trade would have to make more than the extra cost; the real trades would have to beat 95% of random ones; the out-of-sample average would have to hold at least half the in-sample one; the edge per trade would have to be wider than the costs twice over; the typical trade would have to be profitable, not just the outliers; it would have to meet "OOS PF >= 1.2"; it would have to meet "Monte Carlo P(loss after 100 trades) < 25%".
