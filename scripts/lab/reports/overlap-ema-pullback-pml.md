# overlap-ema-pullback-pml: KILL

**Hypothesis.** The overlap-ema-pullback trades that one L2 logistic model of all 15 methods' 2019–2022 trades (the same features plus the method as a one-hot) rates likely to win, kept above its in-sample threshold, earn more per trade than all of them.

Data 2019-01-01 → 2026-11-24 (hash 695dfe74d4cb4458), definition ebdb0d08b67c013d, run 2026-12-05T09:15:03.227Z. In-sample 2019-01-01 → 2022-12-31, out-of-sample 2023-01-01 → 2025-06-30, final hold-out 2025-07-01 → end (sealed: opened only for a PASS candidate).

## Parameters
Chosen on in-sample average R: **(deployed, no grid)**.

| params | IS n | IS avg R |
|---|---|---|
| (deployed, no grid) | 290 | 0.0147 |

Neighbours: none (single cell).

## Metrics (R after $0.30 spread + slippage; last column at $0.50 spread: avg / total)
| segment | n | /day | win | avg win | avg loss | payoff | expectancy | PF | total | max DD | losing streak | t | $0.50 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| in-sample | 290 | 0.28 | 47.6% | 1.038 | -0.915 | 1.135 | 0.015 | 1.03 | 4.3 | 18.8 | 10 | 0.23 | -0.022 / -6.5 |
| out-of-sample | 252 | 0.39 | 40.1% | 1.07 | -0.938 | 1.14 | -0.134 | 0.76 | -33.6 | 33.6 | 8 | -2 | -0.167 / -42.1 |
| final hold-out | sealed | | | | | | | | | | | | |

Per year (IS + OOS, R): 2019 2.2 · 2020 -11.4 · 2021 -1.8 · 2022 13.8 · 2023 -17.8 · 2024 -6.5 · 2025 -10.1. Long 424 trades -0.089R avg · short 118 trades 0.07R avg.

## Critic
- **FAIL** — costs x2: OOS avg R at $0.80 a trade: -0.201
- **FAIL** — entry one bar later: OOS avg R: -0.17 (255 trades)
- **FAIL** — without the top 5% winners: OOS avg R without the best 13: -0.22
- **FAIL** — random-entry baseline: p = 0.8761 over 1000 replications (same count, same hours, random day and side)
- **FAIL** — per-year: losing years (IS + OOS): 2020, 2021, 2023, 2024, 2025
- **FAIL** — long vs short: long 424 trades -0.089R avg, short 118 trades 0.07R avg
- pass — look-ahead probe: IS + OOS avg R -0.054 → -0.071 with the inputs one more bar old

## Monte Carlo (10,000 runs on the OOS trades)
- Total R after 250 trades: 5% -60.8 · 50% -33.5 · 95% -6
- 95th percentile max drawdown: 64.5R (bootstrap, 250 trades) · 47.7R (the real trades reshuffled)
- P(total R < 0 after 100 trades): 89.7%
- Risk of ruin (equity to 70% within 250 trades): 56.06% at 1% risk · 92.65% at 2% risk

## Red flags
- **expectancy <= 0 at $0.50 spread** (criterion): OOS -0.167R
- **p-value > 0.05** (criterion): p = 0.8761
- **OOS expectancy < 50% of in-sample** (minor): IS 0.015R, OOS -0.134R
- **one side carrying everything** (minor): long 424 trades -0.089R avg, short 118 trades 0.07R avg
- **dies at double costs** (minor): OOS avg R at $0.80 a trade: -0.201
- **dies with the entry one bar later** (minor): OOS avg R: -0.17 (255 trades)
- **dies without the top 5% winners** (minor): OOS avg R without the best 13: -0.22
- **more than one losing year** (minor): losing years (IS + OOS): 2020, 2021, 2023, 2024, 2025

## Pass bar
- **missed** — OOS expectancy > 0.05R at $0.50 spread: -0.167R
- **missed** — OOS PF >= 1.2: PF 0.76
- **missed** — p <= 0.05: p = 0.8761
- **missed** — 0-1 minor red flags: 6 minor
- **missed** — Monte Carlo P(loss after 100 trades) < 25%: 89.7%

## Verdict: KILL

**Autopsy.** KILL: out of sample it lost (-0.134R a trade). Why: a realistic spread eats the whole edge (OOS -0.167R); random trades at the same hours do about as well (p = 0.8761); most of the in-sample edge did not carry into 2023–2025 (IS 0.015R, OOS -0.134R); only one direction makes money (long 424 trades -0.089R avg, short 118 trades 0.07R avg); doubling the costs makes it lose (OOS avg R at $0.80 a trade: -0.201); fifteen minutes of delay at the entry kill it (OOS avg R: -0.17 (255 trades)); without its few best winners it loses (OOS avg R without the best 13: -0.22); it lost money in more than one year (losing years (IS + OOS): 2020, 2021, 2023, 2024, 2025); it misses "OOS PF >= 1.2" (PF 0.76); it misses "Monte Carlo P(loss after 100 trades) < 25%" (89.7%). What would have to be true: the average trade would have to make more than the extra cost; the real trades would have to beat 95% of random ones; the out-of-sample average would have to hold at least half the in-sample one; longs and shorts would both have to pay; the edge per trade would have to be wider than the costs twice over; the edge would have to survive a slightly late fill; the typical trade would have to be profitable, not just the outliers; no more than one year in 2019 → mid-2025 could be a loser; it would have to meet "OOS PF >= 1.2"; it would have to meet "Monte Carlo P(loss after 100 trades) < 25%".
