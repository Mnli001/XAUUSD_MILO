# kn-ema-h4: KILL

**Hypothesis.** On the 4-hour chart, EMA 5 crossing EMA 13 (the KN Smart TP SL indicator) with a 1.5 x ATR(14) stop reaches its R target before the stop more often than costs allow.

Data 2019-01-01 → 2026-11-24 (hash 695dfe74d4cb4458), definition 9f353ea7b73d4ff6, run 2026-12-05T12:16:47.684Z. In-sample 2019-01-01 → 2022-12-31, out-of-sample 2023-01-01 → 2025-06-30, final hold-out 2025-07-01 → end (sealed: opened only for a PASS candidate).

## Parameters
Chosen on in-sample average R: **rr=3, trend=both, session=ldn-ny**.

| params | IS n | IS avg R |
|---|---|---|
| rr=1, trend=none, session=all | 224 | 0.0232 |
| rr=1, trend=none, session=ldn-ny | 160 | -0.0122 |
| rr=1, trend=h4, session=all | 117 | 0.0458 |
| rr=1, trend=h4, session=ldn-ny | 77 | 0.0593 |
| rr=1, trend=both, session=all | 96 | 0.1565 |
| rr=1, trend=both, session=ldn-ny | 59 | 0.1541 |
| rr=2, trend=none, session=all | 175 | -0.0247 |
| rr=2, trend=none, session=ldn-ny | 133 | -0.0145 |
| rr=2, trend=h4, session=all | 109 | 0.0197 |
| rr=2, trend=h4, session=ldn-ny | 73 | 0.0839 |
| rr=2, trend=both, session=all | 90 | 0.175 |
| rr=2, trend=both, session=ldn-ny | 55 | 0.2302 |
| rr=3, trend=none, session=all | 168 | -0.053 |
| rr=3, trend=none, session=ldn-ny | 132 | 0.1034 |
| rr=3, trend=h4, session=all | 107 | -0.0327 |
| rr=3, trend=h4, session=ldn-ny | 72 | 0.1272 |
| rr=3, trend=both, session=all | 88 | 0.1309 |
| rr=3, trend=both, session=ldn-ny | 54 | 0.2798 |

Neighbours: rr=2, trend=both, session=ldn-ny → 0.2302; rr=3, trend=h4, session=ldn-ny → 0.1272; rr=3, trend=both, session=all → 0.1309.

## Metrics (R after $0.30 spread + slippage; last column at $0.50 spread: avg / total)
| segment | n | /day | win | avg win | avg loss | payoff | expectancy | PF | total | max DD | losing streak | t | $0.50 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| in-sample | 54 | 0.05 | 38.9% | 2.283 | -0.995 | 2.294 | 0.28 | 1.46 | 15.1 | 8 | 6 | 1.19 | 0.264 / 14.2 |
| out-of-sample | 44 | 0.07 | 38.6% | 2.382 | -0.989 | 2.409 | 0.314 | 1.52 | 13.8 | 6.1 | 6 | 1.19 | 0.301 / 13.2 |
| final hold-out | sealed | | | | | | | | | | | | |

Per year (IS + OOS, R): 2019 -1.6 · 2020 6.3 · 2021 -1.1 · 2022 12.9 · 2023 4.6 · 2024 -2 · 2025 12. Long 65 trades 0.512R avg · short 33 trades -0.133R avg.

## Critic
- pass — costs x2: OOS avg R at $0.80 a trade: 0.289
- pass — entry one bar later: OOS avg R: 0.313 (44 trades)
- pass — without the top 5% winners: OOS avg R without the best 3: 0.118
- **FAIL** — random-entry baseline: p = 0.1059 over 1000 replications (same count, same hours, random day and side)
- **FAIL** — per-year: losing years (IS + OOS): 2019, 2021, 2024
- **FAIL** — long vs short: long 65 trades 0.512R avg, short 33 trades -0.133R avg
- pass — look-ahead probe: IS + OOS avg R 0.295 → 0.443 with the inputs one more bar old

## Monte Carlo (10,000 runs on the OOS trades)
- Total R after 250 trades: 5% 34.4 · 50% 78.1 · 95% 123.1
- 95th percentile max drawdown: 22.6R (bootstrap, 250 trades) · 11.3R (the real trades reshuffled)
- P(total R < 0 after 100 trades): 3.2%
- Risk of ruin (equity to 70% within 250 trades): 0.01% at 1% risk · 1.95% at 2% risk

## Red flags
- **fewer than 150 trades** (fatal): 98 trades in IS + OOS
- **p-value > 0.05** (criterion): p = 0.1059
- **one side carrying everything** (minor): long 65 trades 0.512R avg, short 33 trades -0.133R avg
- **more than one losing year** (minor): losing years (IS + OOS): 2019, 2021, 2024

## Pass bar
- met — OOS expectancy > 0.05R at $0.50 spread: 0.301R
- met — OOS PF >= 1.2: PF 1.52
- **missed** — p <= 0.05: p = 0.1059
- **missed** — 0-1 minor red flags: 2 minor
- met — Monte Carlo P(loss after 100 trades) < 25%: 3.2%

## Verdict: KILL

**Autopsy.** KILL: out of sample it made 0.314R a trade, not enough to trust. Why: there are too few trades to tell an edge from luck (98 trades in IS + OOS); random trades at the same hours do about as well (p = 0.1059); only one direction makes money (long 65 trades 0.512R avg, short 33 trades -0.133R avg); it lost money in more than one year (losing years (IS + OOS): 2019, 2021, 2024). What would have to be true: the setup would have to fire at least 150 times in 2019 → mid-2025; the real trades would have to beat 95% of random ones; longs and shorts would both have to pay; no more than one year in 2019 → mid-2025 could be a loser.
