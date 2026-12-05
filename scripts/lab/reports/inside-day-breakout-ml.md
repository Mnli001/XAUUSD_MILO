# inside-day-breakout-ml: KILL

**Hypothesis.** The inside-day-breakout trades that an L2 logistic model of its own 2019–2022 trades (trend, volatility, range, stop, time, distance to yesterday's and the week's levels, 5-day return, its last 10 closed trades, spread to stop) rates likely to win, kept above the in-sample threshold, earn more per trade than all of them.

Data 2019-01-01 → 2026-11-24 (hash 695dfe74d4cb4458), definition 65f7cad89cdeaf0f, run 2026-12-05T09:14:49.755Z. In-sample 2019-01-01 → 2022-12-31, out-of-sample 2023-01-01 → 2025-06-30, final hold-out 2025-07-01 → end (sealed: opened only for a PASS candidate).

## Parameters
Chosen on in-sample average R: **(deployed, no grid)**.

| params | IS n | IS avg R |
|---|---|---|
| (deployed, no grid) | 28 | 0.638 |

Neighbours: none (single cell).

## Metrics (R after $0.30 spread + slippage; last column at $0.50 spread: avg / total)
| segment | n | /day | win | avg win | avg loss | payoff | expectancy | PF | total | max DD | losing streak | t | $0.50 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| in-sample | 28 | 0.03 | 75% | 1.128 | -0.831 | 1.358 | 0.638 | 4.07 | 17.9 | 1 | 1 | 3.25 | 0.62 / 17.4 |
| out-of-sample | 39 | 0.06 | 41% | 0.709 | -0.825 | 0.859 | -0.196 | 0.6 | -7.6 | 12.9 | 5 | -1.39 | -0.214 / -8.3 |
| final hold-out | sealed | | | | | | | | | | | | |

Per year (IS + OOS, R): 2019 4.6 · 2020 3 · 2021 5.5 · 2022 4.8 · 2023 -6.8 · 2024 -2.9 · 2025 2.7. Long 50 trades 0.123R avg · short 17 trades 0.24R avg.

## Critic
- **FAIL** — costs x2: OOS avg R at $0.80 a trade: -0.232
- **FAIL** — entry one bar later: OOS avg R: -0.181 (40 trades)
- **FAIL** — without the top 5% winners: OOS avg R without the best 2: -0.303
- **FAIL** — random-entry baseline: p = 0.8482 over 1000 replications (same count, same hours, random day and side)
- **FAIL** — per-year: losing years (IS + OOS): 2023, 2024
- pass — long vs short: long 50 trades 0.123R avg, short 17 trades 0.24R avg
- pass — look-ahead probe: IS + OOS avg R 0.153 → 0.072 with the inputs one more bar old

## Monte Carlo (10,000 runs on the OOS trades)
- Total R after 250 trades: 5% -71.8 · 50% -49.1 · 95% -26.2
- 95th percentile max drawdown: 73.8R (bootstrap, 250 trades) · 12.5R (the real trades reshuffled)
- P(total R < 0 after 100 trades): 98.8%
- Risk of ruin (equity to 70% within 250 trades): 87.92% at 1% risk · 99.58% at 2% risk

## Red flags
- **fewer than 150 trades** (fatal): 67 trades in IS + OOS
- **expectancy <= 0 at $0.50 spread** (criterion): OOS -0.214R
- **p-value > 0.05** (criterion): p = 0.8482
- **OOS expectancy < 50% of in-sample** (minor): IS 0.638R, OOS -0.196R
- **dies at double costs** (minor): OOS avg R at $0.80 a trade: -0.232
- **dies with the entry one bar later** (minor): OOS avg R: -0.181 (40 trades)
- **dies without the top 5% winners** (minor): OOS avg R without the best 2: -0.303
- **more than one losing year** (minor): losing years (IS + OOS): 2023, 2024

## Pass bar
- **missed** — OOS expectancy > 0.05R at $0.50 spread: -0.214R
- **missed** — OOS PF >= 1.2: PF 0.6
- **missed** — p <= 0.05: p = 0.8482
- **missed** — 0-1 minor red flags: 5 minor
- **missed** — Monte Carlo P(loss after 100 trades) < 25%: 98.8%

## Verdict: KILL

**Autopsy.** KILL: out of sample it lost (-0.196R a trade). Why: there are too few trades to tell an edge from luck (67 trades in IS + OOS); a realistic spread eats the whole edge (OOS -0.214R); random trades at the same hours do about as well (p = 0.8482); most of the in-sample edge did not carry into 2023–2025 (IS 0.638R, OOS -0.196R); doubling the costs makes it lose (OOS avg R at $0.80 a trade: -0.232); fifteen minutes of delay at the entry kill it (OOS avg R: -0.181 (40 trades)); without its few best winners it loses (OOS avg R without the best 2: -0.303); it lost money in more than one year (losing years (IS + OOS): 2023, 2024); it misses "OOS PF >= 1.2" (PF 0.6); it misses "Monte Carlo P(loss after 100 trades) < 25%" (98.8%). What would have to be true: the setup would have to fire at least 150 times in 2019 → mid-2025; the average trade would have to make more than the extra cost; the real trades would have to beat 95% of random ones; the out-of-sample average would have to hold at least half the in-sample one; the edge per trade would have to be wider than the costs twice over; the edge would have to survive a slightly late fill; the typical trade would have to be profitable, not just the outliers; no more than one year in 2019 → mid-2025 could be a loser; it would have to meet "OOS PF >= 1.2"; it would have to meet "Monte Carlo P(loss after 100 trades) < 25%".
