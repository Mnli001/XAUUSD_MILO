# late-trend-drift-pml: KILL

**Hypothesis.** The late-trend-drift trades that one L2 logistic model of all 15 methods' 2019–2022 trades (the same features plus the method as a one-hot) rates likely to win, kept above its in-sample threshold, earn more per trade than all of them.

Data 2019-01-01 → 2026-11-24 (hash 695dfe74d4cb4458), definition f663517cb35ebf84, run 2026-12-05T09:15:03.302Z. In-sample 2019-01-01 → 2022-12-31, out-of-sample 2023-01-01 → 2025-06-30, final hold-out 2025-07-01 → end (sealed: opened only for a PASS candidate).

## Parameters
Chosen on in-sample average R: **(deployed, no grid)**.

| params | IS n | IS avg R |
|---|---|---|
| (deployed, no grid) | 34 | -0.0397 |

Neighbours: none (single cell).

## Metrics (R after $0.30 spread + slippage; last column at $0.50 spread: avg / total)
| segment | n | /day | win | avg win | avg loss | payoff | expectancy | PF | total | max DD | losing streak | t | $0.50 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| in-sample | 34 | 0.03 | 47.1% | 0.501 | -0.52 | 0.963 | -0.04 | 0.86 | -1.4 | 4.2 | 3 | -0.37 | -0.077 / -2.6 |
| out-of-sample | 36 | 0.06 | 52.8% | 0.64 | -0.485 | 1.32 | 0.109 | 1.48 | 3.9 | 3.7 | 2 | 0.94 | 0.081 / 2.9 |
| final hold-out | sealed | | | | | | | | | | | | |

Per year (IS + OOS, R): 2019 1.7 · 2020 -0.4 · 2021 -3.5 · 2022 0.6 · 2023 5.9 · 2024 0 · 2025 -2.1. Long 62 trades 0.078R avg · short 8 trades -0.281R avg.

## Critic
- pass — costs x2: OOS avg R at $0.80 a trade: 0.054
- pass — entry one bar later: OOS avg R: 0.11 (43 trades)
- pass — without the top 5% winners: OOS avg R without the best 2: 0.059
- pass — random-entry baseline: p = 0.036 over 1000 replications (same count, same hours, random day and side)
- **FAIL** — per-year: losing years (IS + OOS): 2020, 2021, 2025
- pass — long vs short: long 62 trades 0.078R avg, short 8 trades -0.281R avg
- pass — look-ahead probe: IS + OOS avg R 0.037 → 0.053 with the inputs one more bar old

## Monte Carlo (10,000 runs on the OOS trades)
- Total R after 250 trades: 5% 10.1 · 50% 27.3 · 95% 45.2
- 95th percentile max drawdown: 10.8R (bootstrap, 250 trades) · 4.6R (the real trades reshuffled)
- P(total R < 0 after 100 trades): 5.5%
- Risk of ruin (equity to 70% within 250 trades): 0.00% at 1% risk · 0.02% at 2% risk

## Red flags
- **fewer than 150 trades** (fatal): 70 trades in IS + OOS
- **OOS expectancy < 50% of in-sample** (minor): IS -0.04R, OOS 0.109R
- **single-year dependence** (minor): IS + OOS 2.6R, best year 5.9R
- **more than one losing year** (minor): losing years (IS + OOS): 2020, 2021, 2025

## Pass bar
- met — OOS expectancy > 0.05R at $0.50 spread: 0.081R
- met — OOS PF >= 1.2: PF 1.48
- met — p <= 0.05: p = 0.036
- **missed** — 0-1 minor red flags: 3 minor
- met — Monte Carlo P(loss after 100 trades) < 25%: 5.5%

## Verdict: KILL

**Autopsy.** KILL: out of sample it made 0.109R a trade, not enough to trust. Why: there are too few trades to tell an edge from luck (70 trades in IS + OOS); most of the in-sample edge did not carry into 2023–2025 (IS -0.04R, OOS 0.109R); one good year carries the whole record (IS + OOS 2.6R, best year 5.9R); it lost money in more than one year (losing years (IS + OOS): 2020, 2021, 2025). What would have to be true: the setup would have to fire at least 150 times in 2019 → mid-2025; the out-of-sample average would have to hold at least half the in-sample one; the other years together would have to be positive; no more than one year in 2019 → mid-2025 could be a loser.
