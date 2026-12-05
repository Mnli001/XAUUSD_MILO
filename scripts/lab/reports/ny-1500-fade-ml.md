# ny-1500-fade-ml: KILL

**Hypothesis.** The ny-1500-fade trades that an L2 logistic model of its own 2019–2022 trades (trend, volatility, range, stop, time, distance to yesterday's and the week's levels, 5-day return, its last 10 closed trades, spread to stop) rates likely to win, kept above the in-sample threshold, earn more per trade than all of them.

Data 2019-01-01 → 2026-11-24 (hash 695dfe74d4cb4458), definition 6ce03a1dd926e13f, run 2026-12-05T09:14:47.851Z. In-sample 2019-01-01 → 2022-12-31, out-of-sample 2023-01-01 → 2025-06-30, final hold-out 2025-07-01 → end (sealed: opened only for a PASS candidate).

## Parameters
Chosen on in-sample average R: **(deployed, no grid)**.

| params | IS n | IS avg R |
|---|---|---|
| (deployed, no grid) | 109 | 0.2219 |

Neighbours: none (single cell).

## Metrics (R after $0.30 spread + slippage; last column at $0.50 spread: avg / total)
| segment | n | /day | win | avg win | avg loss | payoff | expectancy | PF | total | max DD | losing streak | t | $0.50 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| in-sample | 109 | 0.1 | 56% | 1.111 | -0.908 | 1.224 | 0.222 | 1.56 | 24.2 | 8.6 | 7 | 2.01 | 0.18 / 19.6 |
| out-of-sample | 77 | 0.12 | 40.3% | 1.181 | -1.033 | 1.144 | -0.141 | 0.77 | -10.9 | 16.1 | 11 | -1.03 | -0.183 / -14.1 |
| final hold-out | sealed | | | | | | | | | | | | |

Per year (IS + OOS, R): 2019 4.2 · 2020 5.4 · 2021 6.1 · 2022 8.2 · 2023 -12.4 · 2024 -1.1 · 2025 2.6. Long 106 trades 0.041R avg · short 80 trades 0.112R avg.

## Critic
- **FAIL** — costs x2: OOS avg R at $0.80 a trade: -0.224
- **FAIL** — entry one bar later: OOS avg R: -0.078 (61 trades)
- **FAIL** — without the top 5% winners: OOS avg R without the best 4: -0.256
- **FAIL** — random-entry baseline: p = 0.7233 over 1000 replications (same count, same hours, random day and side)
- **FAIL** — per-year: losing years (IS + OOS): 2023, 2024
- pass — long vs short: long 106 trades 0.041R avg, short 80 trades 0.112R avg
- pass — look-ahead probe: IS + OOS avg R 0.071 → 0.039 with the inputs one more bar old

## Monte Carlo (10,000 runs on the OOS trades)
- Total R after 250 trades: 5% -65.8 · 50% -35.5 · 95% -3.9
- 95th percentile max drawdown: 70.3R (bootstrap, 250 trades) · 22.3R (the real trades reshuffled)
- P(total R < 0 after 100 trades): 88.3%
- Risk of ruin (equity to 70% within 250 trades): 62.61% at 1% risk · 92.97% at 2% risk

## Red flags
- **expectancy <= 0 at $0.50 spread** (criterion): OOS -0.183R
- **p-value > 0.05** (criterion): p = 0.7233
- **OOS expectancy < 50% of in-sample** (minor): IS 0.222R, OOS -0.141R
- **dies at double costs** (minor): OOS avg R at $0.80 a trade: -0.224
- **dies with the entry one bar later** (minor): OOS avg R: -0.078 (61 trades)
- **dies without the top 5% winners** (minor): OOS avg R without the best 4: -0.256
- **more than one losing year** (minor): losing years (IS + OOS): 2023, 2024

## Pass bar
- **missed** — OOS expectancy > 0.05R at $0.50 spread: -0.183R
- **missed** — OOS PF >= 1.2: PF 0.77
- **missed** — p <= 0.05: p = 0.7233
- **missed** — 0-1 minor red flags: 5 minor
- **missed** — Monte Carlo P(loss after 100 trades) < 25%: 88.3%

## Verdict: KILL

**Autopsy.** KILL: out of sample it lost (-0.141R a trade). Why: a realistic spread eats the whole edge (OOS -0.183R); random trades at the same hours do about as well (p = 0.7233); most of the in-sample edge did not carry into 2023–2025 (IS 0.222R, OOS -0.141R); doubling the costs makes it lose (OOS avg R at $0.80 a trade: -0.224); fifteen minutes of delay at the entry kill it (OOS avg R: -0.078 (61 trades)); without its few best winners it loses (OOS avg R without the best 4: -0.256); it lost money in more than one year (losing years (IS + OOS): 2023, 2024); it misses "OOS PF >= 1.2" (PF 0.77); it misses "Monte Carlo P(loss after 100 trades) < 25%" (88.3%). What would have to be true: the average trade would have to make more than the extra cost; the real trades would have to beat 95% of random ones; the out-of-sample average would have to hold at least half the in-sample one; the edge per trade would have to be wider than the costs twice over; the edge would have to survive a slightly late fill; the typical trade would have to be profitable, not just the outliers; no more than one year in 2019 → mid-2025 could be a loser; it would have to meet "OOS PF >= 1.2"; it would have to meet "Monte Carlo P(loss after 100 trades) < 25%".
