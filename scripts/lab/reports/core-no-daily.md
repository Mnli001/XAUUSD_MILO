# core-no-daily: KILL

**Hypothesis.** Without the daily trend filter (4-hour trend only, no minimum daily strength): the first 15-minute close out of the Asian (00–07 UTC), New York opening (12:30–13:30) or second-hour (13:30–14:30) range, in the direction the daily and 4-hour trends agree on, reaches 2–3R before the stop at the range middle.

Data 2019-01-01 → 2026-11-24 (hash 695dfe74d4cb4458), definition a4fc88b38cad8cac, run 2026-12-05T12:08:36.344Z. In-sample 2019-01-01 → 2022-12-31, out-of-sample 2023-01-01 → 2025-06-30, final hold-out 2025-07-01 → end (sealed: opened only for a PASS candidate).

## Parameters
Chosen on in-sample average R: **(deployed, no grid)**.

| params | IS n | IS avg R |
|---|---|---|
| (deployed, no grid) | 426 | 0.0651 |

Neighbours: none (single cell).

## Metrics (R after $0.30 spread + slippage; last column at $0.50 spread: avg / total)
| segment | n | /day | win | avg win | avg loss | payoff | expectancy | PF | total | max DD | losing streak | t | $0.50 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| in-sample | 426 | 0.41 | 44.8% | 1.048 | -0.734 | 1.428 | 0.065 | 1.16 | 27.7 | 11.1 | 8 | 1.24 | 0.042 / 17.8 |
| out-of-sample | 386 | 0.59 | 47.9% | 0.932 | -0.743 | 1.255 | 0.06 | 1.16 | 23.1 | 15.3 | 10 | 1.14 | 0.04 / 15.3 |
| final hold-out | sealed | | | | | | | | | | | | |

Per year (IS + OOS, R): 2019 -0.7 · 2020 9.2 · 2021 3.8 · 2022 16.6 · 2023 0 · 2024 8.4 · 2025 17. Long 450 trades 0.127R avg · short 362 trades -0.017R avg.

## Critic
- pass — costs x2: OOS avg R at $0.80 a trade: 0.02
- pass — entry one bar later: OOS avg R: 0.043 (386 trades)
- **FAIL** — without the top 5% winners: OOS avg R without the best 20: -0.064
- pass — random-entry baseline: p = 0.024 over 1000 replications (same count, same hours, random day and side)
- pass — per-year: losing years (IS + OOS): 2019
- **FAIL** — long vs short: long 450 trades 0.127R avg, short 362 trades -0.017R avg
- pass — look-ahead probe: IS + OOS avg R 0.063 → 0.091 with the inputs one more bar old

## Monte Carlo (10,000 runs on the OOS trades)
- Total R after 250 trades: 5% -11.6 · 50% 14.7 · 95% 41.9
- 95th percentile max drawdown: 25.2R (bootstrap, 250 trades) · 23.6R (the real trades reshuffled)
- P(total R < 0 after 100 trades): 28.3%
- Risk of ruin (equity to 70% within 250 trades): 0.21% at 1% risk · 8.92% at 2% risk

## Red flags
- **profit from fewer than 10% of trades** (minor): the best 2.3% of OOS trades hold all the net profit
- **one side carrying everything** (minor): long 450 trades 0.127R avg, short 362 trades -0.017R avg
- **dies without the top 5% winners** (minor): OOS avg R without the best 20: -0.064

## Pass bar
- **missed** — OOS expectancy > 0.05R at $0.50 spread: 0.04R
- **missed** — OOS PF >= 1.2: PF 1.16
- met — p <= 0.05: p = 0.024
- **missed** — 0-1 minor red flags: 3 minor
- **missed** — Monte Carlo P(loss after 100 trades) < 25%: 28.3%

## Verdict: KILL

**Autopsy.** KILL: out of sample it made 0.06R a trade, not enough to trust. Why: the net profit rests on a handful of trades (the best 2.3% of OOS trades hold all the net profit); only one direction makes money (long 450 trades 0.127R avg, short 362 trades -0.017R avg); without its few best winners it loses (OOS avg R without the best 20: -0.064); it misses "OOS expectancy > 0.05R at $0.50 spread" (0.04R); it misses "OOS PF >= 1.2" (PF 1.16); it misses "Monte Carlo P(loss after 100 trades) < 25%" (28.3%). What would have to be true: the profit would have to be spread over more of the trades; longs and shorts would both have to pay; the typical trade would have to be profitable, not just the outliers; it would have to meet "OOS expectancy > 0.05R at $0.50 spread"; it would have to meet "OOS PF >= 1.2"; it would have to meet "Monte Carlo P(loss after 100 trades) < 25%".
