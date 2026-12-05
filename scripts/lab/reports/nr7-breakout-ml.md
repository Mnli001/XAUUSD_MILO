# nr7-breakout-ml: KILL

**Hypothesis.** The nr7-breakout trades that an L2 logistic model of its own 2019–2022 trades (trend, volatility, range, stop, time, distance to yesterday's and the week's levels, 5-day return, its last 10 closed trades, spread to stop) rates likely to win, kept above the in-sample threshold, earn more per trade than all of them.

Data 2019-01-01 → 2026-11-24 (hash 695dfe74d4cb4458), definition 09a1d316eafc8a96, run 2026-12-05T09:14:50.698Z. In-sample 2019-01-01 → 2022-12-31, out-of-sample 2023-01-01 → 2025-06-30, final hold-out 2025-07-01 → end (sealed: opened only for a PASS candidate).

## Parameters
Chosen on in-sample average R: **(deployed, no grid)**.

| params | IS n | IS avg R |
|---|---|---|
| (deployed, no grid) | 64 | 0.1626 |

Neighbours: none (single cell).

## Metrics (R after $0.30 spread + slippage; last column at $0.50 spread: avg / total)
| segment | n | /day | win | avg win | avg loss | payoff | expectancy | PF | total | max DD | losing streak | t | $0.50 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| in-sample | 64 | 0.06 | 54.7% | 1.029 | -0.883 | 1.166 | 0.163 | 1.41 | 10.4 | 6 | 4 | 1.11 | 0.143 / 9.2 |
| out-of-sample | 44 | 0.07 | 38.6% | 0.902 | -0.932 | 0.968 | -0.223 | 0.61 | -9.8 | 12.7 | 6 | -1.44 | -0.241 / -10.6 |
| final hold-out | sealed | | | | | | | | | | | | |

Per year (IS + OOS, R): 2019 -2.1 · 2020 5.3 · 2021 -1.3 · 2022 8.8 · 2023 -3.4 · 2024 -5.1 · 2025 -0.9. Long 40 trades -0.095R avg · short 68 trades 0.064R avg.

## Critic
- **FAIL** — costs x2: OOS avg R at $0.80 a trade: -0.258
- **FAIL** — entry one bar later: OOS avg R: -0.134 (53 trades)
- **FAIL** — without the top 5% winners: OOS avg R without the best 3: -0.4
- **FAIL** — random-entry baseline: p = 0.8981 over 1000 replications (same count, same hours, random day and side)
- **FAIL** — per-year: losing years (IS + OOS): 2019, 2021, 2023, 2024, 2025
- **FAIL** — long vs short: long 40 trades -0.095R avg, short 68 trades 0.064R avg
- pass — look-ahead probe: IS + OOS avg R 0.005 → 0.079 with the inputs one more bar old

## Monte Carlo (10,000 runs on the OOS trades)
- Total R after 250 trades: 5% -82 · 50% -56.2 · 95% -29.6
- 95th percentile max drawdown: 84.7R (bootstrap, 250 trades) · 16R (the real trades reshuffled)
- P(total R < 0 after 100 trades): 98.3%
- Risk of ruin (equity to 70% within 250 trades): 93.62% at 1% risk · 99.71% at 2% risk

## Red flags
- **fewer than 150 trades** (fatal): 108 trades in IS + OOS
- **expectancy <= 0 at $0.50 spread** (criterion): OOS -0.241R
- **p-value > 0.05** (criterion): p = 0.8981
- **OOS expectancy < 50% of in-sample** (minor): IS 0.163R, OOS -0.223R
- **single-year dependence** (minor): IS + OOS 0.6R, best year 8.8R
- **one side carrying everything** (minor): long 40 trades -0.095R avg, short 68 trades 0.064R avg
- **dies at double costs** (minor): OOS avg R at $0.80 a trade: -0.258
- **dies with the entry one bar later** (minor): OOS avg R: -0.134 (53 trades)
- **dies without the top 5% winners** (minor): OOS avg R without the best 3: -0.4
- **more than one losing year** (minor): losing years (IS + OOS): 2019, 2021, 2023, 2024, 2025

## Pass bar
- **missed** — OOS expectancy > 0.05R at $0.50 spread: -0.241R
- **missed** — OOS PF >= 1.2: PF 0.61
- **missed** — p <= 0.05: p = 0.8981
- **missed** — 0-1 minor red flags: 7 minor
- **missed** — Monte Carlo P(loss after 100 trades) < 25%: 98.3%

## Verdict: KILL

**Autopsy.** KILL: out of sample it lost (-0.223R a trade). Why: there are too few trades to tell an edge from luck (108 trades in IS + OOS); a realistic spread eats the whole edge (OOS -0.241R); random trades at the same hours do about as well (p = 0.8981); most of the in-sample edge did not carry into 2023–2025 (IS 0.163R, OOS -0.223R); one good year carries the whole record (IS + OOS 0.6R, best year 8.8R); only one direction makes money (long 40 trades -0.095R avg, short 68 trades 0.064R avg); doubling the costs makes it lose (OOS avg R at $0.80 a trade: -0.258); fifteen minutes of delay at the entry kill it (OOS avg R: -0.134 (53 trades)); without its few best winners it loses (OOS avg R without the best 3: -0.4); it lost money in more than one year (losing years (IS + OOS): 2019, 2021, 2023, 2024, 2025); it misses "OOS PF >= 1.2" (PF 0.61); it misses "Monte Carlo P(loss after 100 trades) < 25%" (98.3%). What would have to be true: the setup would have to fire at least 150 times in 2019 → mid-2025; the average trade would have to make more than the extra cost; the real trades would have to beat 95% of random ones; the out-of-sample average would have to hold at least half the in-sample one; the other years together would have to be positive; longs and shorts would both have to pay; the edge per trade would have to be wider than the costs twice over; the edge would have to survive a slightly late fill; the typical trade would have to be profitable, not just the outliers; no more than one year in 2019 → mid-2025 could be a loser; it would have to meet "OOS PF >= 1.2"; it would have to meet "Monte Carlo P(loss after 100 trades) < 25%".
