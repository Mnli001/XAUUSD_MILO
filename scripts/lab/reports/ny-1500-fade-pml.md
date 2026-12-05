# ny-1500-fade-pml: KILL

**Hypothesis.** The ny-1500-fade trades that one L2 logistic model of all 15 methods' 2019–2022 trades (the same features plus the method as a one-hot) rates likely to win, kept above its in-sample threshold, earn more per trade than all of them.

Data 2019-01-01 → 2026-11-24 (hash 695dfe74d4cb4458), definition ac4371d0112574c2, run 2026-12-05T09:15:02.242Z. In-sample 2019-01-01 → 2022-12-31, out-of-sample 2023-01-01 → 2025-06-30, final hold-out 2025-07-01 → end (sealed: opened only for a PASS candidate).

## Parameters
Chosen on in-sample average R: **(deployed, no grid)**.

| params | IS n | IS avg R |
|---|---|---|
| (deployed, no grid) | 104 | 0.0681 |

Neighbours: none (single cell).

## Metrics (R after $0.30 spread + slippage; last column at $0.50 spread: avg / total)
| segment | n | /day | win | avg win | avg loss | payoff | expectancy | PF | total | max DD | losing streak | t | $0.50 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| in-sample | 104 | 0.1 | 50% | 1.023 | -0.887 | 1.153 | 0.068 | 1.15 | 7.1 | 8 | 5 | 0.63 | 0.027 / 2.9 |
| out-of-sample | 107 | 0.16 | 43.9% | 1.363 | -1.019 | 1.338 | 0.027 | 1.05 | 2.9 | 9.8 | 7 | 0.22 | -0.015 / -1.7 |
| final hold-out | sealed | | | | | | | | | | | | |

Per year (IS + OOS, R): 2019 2.2 · 2020 1.4 · 2021 2.6 · 2022 0.5 · 2023 -3.7 · 2024 3.1 · 2025 3.5. Long 116 trades -0.006R avg · short 95 trades 0.113R avg.

## Critic
- **FAIL** — costs x2: OOS avg R at $0.80 a trade: -0.058
- **FAIL** — entry one bar later: OOS avg R: -0.021 (101 trades)
- **FAIL** — without the top 5% winners: OOS avg R without the best 6: -0.087
- **FAIL** — random-entry baseline: p = 0.1878 over 1000 replications (same count, same hours, random day and side)
- pass — per-year: losing years (IS + OOS): 2023
- **FAIL** — long vs short: long 116 trades -0.006R avg, short 95 trades 0.113R avg
- pass — look-ahead probe: IS + OOS avg R 0.047 → -0.02 with the inputs one more bar old

## Monte Carlo (10,000 runs on the OOS trades)
- Total R after 250 trades: 5% -26.4 · 50% 6.7 · 95% 39.9
- 95th percentile max drawdown: 39R (bootstrap, 250 trades) · 18.9R (the real trades reshuffled)
- P(total R < 0 after 100 trades): 41.6%
- Risk of ruin (equity to 70% within 250 trades): 4.38% at 1% risk · 31.15% at 2% risk

## Red flags
- **expectancy <= 0 at $0.50 spread** (criterion): OOS -0.015R
- **p-value > 0.05** (criterion): p = 0.1878
- **OOS expectancy < 50% of in-sample** (minor): IS 0.068R, OOS 0.027R
- **profit from fewer than 10% of trades** (minor): the best 1.9% of OOS trades hold all the net profit
- **one side carrying everything** (minor): long 116 trades -0.006R avg, short 95 trades 0.113R avg
- **dies at double costs** (minor): OOS avg R at $0.80 a trade: -0.058
- **dies with the entry one bar later** (minor): OOS avg R: -0.021 (101 trades)
- **dies without the top 5% winners** (minor): OOS avg R without the best 6: -0.087

## Pass bar
- **missed** — OOS expectancy > 0.05R at $0.50 spread: -0.015R
- **missed** — OOS PF >= 1.2: PF 1.05
- **missed** — p <= 0.05: p = 0.1878
- **missed** — 0-1 minor red flags: 6 minor
- **missed** — Monte Carlo P(loss after 100 trades) < 25%: 41.6%

## Verdict: KILL

**Autopsy.** KILL: out of sample it made 0.027R a trade, not enough to trust. Why: a realistic spread eats the whole edge (OOS -0.015R); random trades at the same hours do about as well (p = 0.1878); most of the in-sample edge did not carry into 2023–2025 (IS 0.068R, OOS 0.027R); the net profit rests on a handful of trades (the best 1.9% of OOS trades hold all the net profit); only one direction makes money (long 116 trades -0.006R avg, short 95 trades 0.113R avg); doubling the costs makes it lose (OOS avg R at $0.80 a trade: -0.058); fifteen minutes of delay at the entry kill it (OOS avg R: -0.021 (101 trades)); without its few best winners it loses (OOS avg R without the best 6: -0.087); it misses "OOS PF >= 1.2" (PF 1.05); it misses "Monte Carlo P(loss after 100 trades) < 25%" (41.6%). What would have to be true: the average trade would have to make more than the extra cost; the real trades would have to beat 95% of random ones; the out-of-sample average would have to hold at least half the in-sample one; the profit would have to be spread over more of the trades; longs and shorts would both have to pay; the edge per trade would have to be wider than the costs twice over; the edge would have to survive a slightly late fill; the typical trade would have to be profitable, not just the outliers; it would have to meet "OOS PF >= 1.2"; it would have to meet "Monte Carlo P(loss after 100 trades) < 25%".
