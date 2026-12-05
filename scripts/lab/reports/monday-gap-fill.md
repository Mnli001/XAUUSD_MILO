# monday-gap-fill: KILL

**Hypothesis.** When gold is still at least g daily ATR away from Friday's close at 00:15 UTC on Monday, it returns to Friday's close before 20:00 UTC more often than the stop pays for.

Data 2019-01-01 → 2026-11-24 (hash 695dfe74d4cb4458), definition 311ba3e3be9b62dd, run 2026-12-05T07:24:29.628Z. In-sample 2019-01-01 → 2022-12-31, out-of-sample 2023-01-01 → 2025-06-30, final hold-out 2025-07-01 → end (sealed: opened only for a PASS candidate).

## Parameters
Chosen on in-sample average R: **g=0.1, s=1** — **FRAGILE**.

| params | IS n | IS avg R |
|---|---|---|
| g=0.1, s=0.5 | 71 | -0.4202 |
| g=0.1, s=1 | 71 | -0.2156 |
| g=0.2, s=0.5 | 26 | -0.0323 |
| g=0.2, s=1 | 26 | -0.0312 |
| g=0.3, s=0.5 | 16 | 0.0905 |
| g=0.3, s=1 | 16 | 0.1146 |

Neighbours: g=0.2, s=1 → -0.0312; g=0.1, s=0.5 → -0.4202.

## Metrics (R after $0.30 spread + slippage; last column at $0.50 spread: avg / total)
| segment | n | /day | win | avg win | avg loss | payoff | expectancy | PF | total | max DD | losing streak | t | $0.50 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| in-sample | 71 | 0.07 | 45.1% | 0.846 | -1.087 | 0.778 | -0.216 | 0.64 | -15.3 | 15.3 | 7 | -1.85 | -0.262 / -18.6 |
| out-of-sample | 60 | 0.09 | 58.3% | 0.872 | -1.078 | 0.809 | 0.06 | 1.13 | 3.6 | 3.5 | 3 | 0.47 | 0.021 / 1.3 |
| final hold-out | sealed | | | | | | | | | | | | |

Per year (IS + OOS, R): 2019 -7.1 · 2020 1.5 · 2021 -0.6 · 2022 -8.9 · 2023 2.1 · 2024 -0.1 · 2025 1.8. Long 74 trades -0.062R avg · short 57 trades -0.126R avg.

## Critic
- **FAIL** — costs x2: OOS avg R at $0.80 a trade: -0.017
- pass — entry one bar later: OOS avg R: 0.06 (60 trades)
- pass — without the top 5% winners: OOS avg R without the best 3: 0.011
- **FAIL** — random-entry baseline: p = 0.1419 over 1000 replications (same count, same hours, random day and side)
- **FAIL** — per-year: losing years (IS + OOS): 2019, 2021, 2022, 2024
- **FAIL** — long vs short: long 74 trades -0.062R avg, short 57 trades -0.126R avg
- pass — look-ahead probe: IS + OOS avg R -0.09 → -0.09 with the inputs one more bar old

## Monte Carlo (10,000 runs on the OOS trades)
- Total R after 250 trades: 5% -10.4 · 50% 15.1 · 95% 40.1
- 95th percentile max drawdown: 24.2R (bootstrap, 250 trades) · 10.1R (the real trades reshuffled)
- P(total R < 0 after 100 trades): 27.3%
- Risk of ruin (equity to 70% within 250 trades): 0.19% at 1% risk · 7.50% at 2% risk

## Red flags
- **fewer than 150 trades** (fatal): 131 trades in IS + OOS
- **p-value > 0.05** (criterion): p = 0.1419
- **OOS expectancy < 50% of in-sample** (minor): IS -0.216R, OOS 0.06R
- **profit from fewer than 10% of trades** (minor): the best 6.7% of OOS trades hold all the net profit
- **FRAGILE params** (minor): a neighbour of the chosen parameters loses in-sample
- **one side carrying everything** (minor): long 74 trades -0.062R avg, short 57 trades -0.126R avg
- **dies at double costs** (minor): OOS avg R at $0.80 a trade: -0.017
- **more than one losing year** (minor): losing years (IS + OOS): 2019, 2021, 2022, 2024

## Pass bar
- **missed** — OOS expectancy > 0.05R at $0.50 spread: 0.021R
- **missed** — OOS PF >= 1.2: PF 1.13
- **missed** — p <= 0.05: p = 0.1419
- **missed** — 0-1 minor red flags: 6 minor
- **missed** — Monte Carlo P(loss after 100 trades) < 25%: 27.3%

## Verdict: KILL

**Autopsy.** KILL: out of sample it made 0.06R a trade, not enough to trust. Why: there are too few trades to tell an edge from luck (131 trades in IS + OOS); random trades at the same hours do about as well (p = 0.1419); most of the in-sample edge did not carry into 2023–2025 (IS -0.216R, OOS 0.06R); the net profit rests on a handful of trades (the best 6.7% of OOS trades hold all the net profit); the chosen settings sit on a peak: their neighbours lose (a neighbour of the chosen parameters loses in-sample); only one direction makes money (long 74 trades -0.062R avg, short 57 trades -0.126R avg); doubling the costs makes it lose (OOS avg R at $0.80 a trade: -0.017); it lost money in more than one year (losing years (IS + OOS): 2019, 2021, 2022, 2024); it misses "OOS expectancy > 0.05R at $0.50 spread" (0.021R); it misses "OOS PF >= 1.2" (PF 1.13); it misses "Monte Carlo P(loss after 100 trades) < 25%" (27.3%). What would have to be true: the setup would have to fire at least 150 times in 2019 → mid-2025; the real trades would have to beat 95% of random ones; the out-of-sample average would have to hold at least half the in-sample one; the profit would have to be spread over more of the trades; nearby settings would have to make money too; longs and shorts would both have to pay; the edge per trade would have to be wider than the costs twice over; no more than one year in 2019 → mid-2025 could be a loser; it would have to meet "OOS expectancy > 0.05R at $0.50 spread"; it would have to meet "OOS PF >= 1.2"; it would have to meet "Monte Carlo P(loss after 100 trades) < 25%".
