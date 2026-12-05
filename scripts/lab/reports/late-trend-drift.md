# late-trend-drift: KILL

**Hypothesis.** On a strong trend day, a 17:00–19:00 UTC close near the day's extreme in the trend's direction keeps drifting that way into the 20:00 UTC close.

Data 2019-01-01 → 2026-11-24 (hash 695dfe74d4cb4458), definition c16a87de88683d05, run 2026-12-05T07:24:36.807Z. In-sample 2019-01-01 → 2022-12-31, out-of-sample 2023-01-01 → 2025-06-30, final hold-out 2025-07-01 → end (sealed: opened only for a PASS candidate).

## Parameters
Chosen on in-sample average R: **thr=65, s=0.25, rr=1** — **FRAGILE**.

| params | IS n | IS avg R |
|---|---|---|
| thr=35, s=0.15, rr=1 | 65 | -0.1065 |
| thr=35, s=0.15, rr=1.5 | 65 | -0.1912 |
| thr=35, s=0.25, rr=1 | 65 | -0.0653 |
| thr=35, s=0.25, rr=1.5 | 65 | -0.067 |
| thr=50, s=0.15, rr=1 | 59 | -0.0991 |
| thr=50, s=0.15, rr=1.5 | 59 | -0.2008 |
| thr=50, s=0.25, rr=1 | 59 | -0.0761 |
| thr=50, s=0.25, rr=1.5 | 59 | -0.0777 |
| thr=65, s=0.15, rr=1 | 51 | -0.1083 |
| thr=65, s=0.15, rr=1.5 | 51 | -0.1954 |
| thr=65, s=0.25, rr=1 | 51 | -0.064 |
| thr=65, s=0.25, rr=1.5 | 51 | -0.0658 |

Neighbours: thr=50, s=0.25, rr=1 → -0.0761; thr=65, s=0.15, rr=1 → -0.1083; thr=65, s=0.25, rr=1.5 → -0.0658.

## Metrics (R after $0.30 spread + slippage; last column at $0.50 spread: avg / total)
| segment | n | /day | win | avg win | avg loss | payoff | expectancy | PF | total | max DD | losing streak | t | $0.50 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| in-sample | 51 | 0.05 | 43.1% | 0.513 | -0.502 | 1.022 | -0.064 | 0.78 | -3.3 | 7.5 | 5 | -0.72 | -0.1 / -5.1 |
| out-of-sample | 44 | 0.07 | 52.3% | 0.635 | -0.469 | 1.354 | 0.108 | 1.48 | 4.8 | 3.7 | 4 | 1.05 | 0.081 / 3.6 |
| final hold-out | sealed | | | | | | | | | | | | |

Per year (IS + OOS, R): 2019 1.4 · 2020 0.4 · 2021 -6.1 · 2022 0.4 · 2023 6.4 · 2024 -0.2 · 2025 -1.6. Long 79 trades 0.081R avg · short 16 trades -0.309R avg.

## Critic
- pass — costs x2: OOS avg R at $0.80 a trade: 0.053
- pass — entry one bar later: OOS avg R: 0.112 (44 trades)
- pass — without the top 5% winners: OOS avg R without the best 3: 0.046
- pass — random-entry baseline: p = 0.025 over 1000 replications (same count, same hours, random day and side)
- **FAIL** — per-year: losing years (IS + OOS): 2021, 2024, 2025
- pass — long vs short: long 79 trades 0.081R avg, short 16 trades -0.309R avg
- pass — look-ahead probe: IS + OOS avg R 0.016 → 0.053 with the inputs one more bar old

## Monte Carlo (10,000 runs on the OOS trades)
- Total R after 250 trades: 5% 9.7 · 50% 27 · 95% 44.6
- 95th percentile max drawdown: 10.7R (bootstrap, 250 trades) · 4.9R (the real trades reshuffled)
- P(total R < 0 after 100 trades): 5.3%
- Risk of ruin (equity to 70% within 250 trades): 0.00% at 1% risk · 0.02% at 2% risk

## Red flags
- **fewer than 150 trades** (fatal): 95 trades in IS + OOS
- **OOS expectancy < 50% of in-sample** (minor): IS -0.064R, OOS 0.108R
- **FRAGILE params** (minor): a neighbour of the chosen parameters loses in-sample
- **single-year dependence** (minor): IS + OOS 1.5R, best year 6.4R
- **more than one losing year** (minor): losing years (IS + OOS): 2021, 2024, 2025

## Pass bar
- met — OOS expectancy > 0.05R at $0.50 spread: 0.081R
- met — OOS PF >= 1.2: PF 1.48
- met — p <= 0.05: p = 0.025
- **missed** — 0-1 minor red flags: 4 minor
- met — Monte Carlo P(loss after 100 trades) < 25%: 5.3%

## Verdict: KILL

**Autopsy.** KILL: out of sample it made 0.108R a trade, not enough to trust. Why: there are too few trades to tell an edge from luck (95 trades in IS + OOS); most of the in-sample edge did not carry into 2023–2025 (IS -0.064R, OOS 0.108R); the chosen settings sit on a peak: their neighbours lose (a neighbour of the chosen parameters loses in-sample); one good year carries the whole record (IS + OOS 1.5R, best year 6.4R); it lost money in more than one year (losing years (IS + OOS): 2021, 2024, 2025). What would have to be true: the setup would have to fire at least 150 times in 2019 → mid-2025; the out-of-sample average would have to hold at least half the in-sample one; nearby settings would have to make money too; the other years together would have to be positive; no more than one year in 2019 → mid-2025 could be a loser.
