# kn-ema-d1: KILL

**Hypothesis.** On the daily chart, EMA 5 crossing EMA 13 (the KN Smart TP SL indicator) with a 1.5 x ATR(14) stop reaches its R target before the stop more often than costs allow.

Data 2019-01-01 → 2026-11-24 (hash 695dfe74d4cb4458), definition 0d8ef9b160d26394, run 2026-12-05T12:16:54.529Z. In-sample 2019-01-01 → 2022-12-31, out-of-sample 2023-01-01 → 2025-06-30, final hold-out 2025-07-01 → end (sealed: opened only for a PASS candidate).

## Parameters
Chosen on in-sample average R: **rr=1, trend=none, session=all** — **FRAGILE**.

| params | IS n | IS avg R |
|---|---|---|
| rr=1, trend=none, session=all | 39 | 0.1785 |
| rr=1, trend=none, session=ldn-ny | 0 | 0 |
| rr=1, trend=h4, session=all | 39 | 0.0848 |
| rr=1, trend=h4, session=ldn-ny | 0 | 0 |
| rr=1, trend=both, session=all | 30 | -0.0053 |
| rr=1, trend=both, session=ldn-ny | 0 | 0 |
| rr=2, trend=none, session=all | 37 | 0.0542 |
| rr=2, trend=none, session=ldn-ny | 0 | 0 |
| rr=2, trend=h4, session=all | 37 | -0.0613 |
| rr=2, trend=h4, session=ldn-ny | 0 | 0 |
| rr=2, trend=both, session=all | 30 | -0.0574 |
| rr=2, trend=both, session=ldn-ny | 0 | 0 |
| rr=3, trend=none, session=all | 37 | 0.1262 |
| rr=3, trend=none, session=ldn-ny | 0 | 0 |
| rr=3, trend=h4, session=all | 37 | 0.0107 |
| rr=3, trend=h4, session=ldn-ny | 0 | 0 |
| rr=3, trend=both, session=all | 30 | 0.0111 |
| rr=3, trend=both, session=ldn-ny | 0 | 0 |

Neighbours: rr=2, trend=none, session=all → 0.0542; rr=1, trend=h4, session=all → 0.0848; rr=1, trend=none, session=ldn-ny → 0.

## Metrics (R after $0.30 spread + slippage; last column at $0.50 spread: avg / total)
| segment | n | /day | win | avg win | avg loss | payoff | expectancy | PF | total | max DD | losing streak | t | $0.50 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| in-sample | 39 | 0.04 | 64.1% | 0.787 | -0.908 | 0.867 | 0.178 | 1.55 | 7 | 3.2 | 4 | 1.26 | 0.173 / 6.7 |
| out-of-sample | 41 | 0.06 | 61% | 0.884 | -0.963 | 0.917 | 0.163 | 1.43 | 6.7 | 4.1 | 3 | 1.1 | 0.158 / 6.5 |
| final hold-out | sealed | | | | | | | | | | | | |

Per year (IS + OOS, R): 2019 -1 · 2020 1.9 · 2021 3 · 2022 3.4 · 2023 6 · 2024 0.3 · 2025 0.7. Long 40 trades 0.22R avg · short 40 trades 0.121R avg.

## Critic
- pass — costs x2: OOS avg R at $0.80 a trade: 0.153
- pass — entry one bar later: OOS avg R: 0.163 (41 trades)
- pass — without the top 5% winners: OOS avg R without the best 3: 0.097
- **FAIL** — random-entry baseline: p = 0.1279 over 1000 replications (same count, same hours, random day and side)
- pass — per-year: losing years (IS + OOS): 2019
- pass — long vs short: long 40 trades 0.22R avg, short 40 trades 0.121R avg
- pass — look-ahead probe: IS + OOS avg R 0.171 → 0.171 with the inputs one more bar old

## Monte Carlo (10,000 runs on the OOS trades)
- Total R after 250 trades: 5% 16.2 · 50% 40.6 · 95% 65.1
- 95th percentile max drawdown: 14.3R (bootstrap, 250 trades) · 6.4R (the real trades reshuffled)
- P(total R < 0 after 100 trades): 4.5%
- Risk of ruin (equity to 70% within 250 trades): 0.00% at 1% risk · 0.20% at 2% risk

## Red flags
- **fewer than 150 trades** (fatal): 80 trades in IS + OOS
- **p-value > 0.05** (criterion): p = 0.1279
- **FRAGILE params** (minor): a neighbour of the chosen parameters loses in-sample

## Pass bar
- met — OOS expectancy > 0.05R at $0.50 spread: 0.158R
- met — OOS PF >= 1.2: PF 1.43
- **missed** — p <= 0.05: p = 0.1279
- met — 0-1 minor red flags: 1 minor
- met — Monte Carlo P(loss after 100 trades) < 25%: 4.5%

## Verdict: KILL

**Autopsy.** KILL: out of sample it made 0.163R a trade, not enough to trust. Why: there are too few trades to tell an edge from luck (80 trades in IS + OOS); random trades at the same hours do about as well (p = 0.1279); the chosen settings sit on a peak: their neighbours lose (a neighbour of the chosen parameters loses in-sample). What would have to be true: the setup would have to fire at least 150 times in 2019 → mid-2025; the real trades would have to beat 95% of random ones; nearby settings would have to make money too.
