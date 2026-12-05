# asian-fade-london: KILL

**Hypothesis.** When London (07:00–10:00 UTC) pokes beyond the Asian 00:00–07:00 UTC range and a 15-minute bar closes back inside, the breakout was false and fading it pays.

Data 2019-01-01 → 2026-11-24 (hash 695dfe74d4cb4458), definition c9295b287ca42915, run 2026-12-05T07:24:23.082Z. In-sample 2019-01-01 → 2022-12-31, out-of-sample 2023-01-01 → 2025-06-30, final hold-out 2025-07-01 → end (sealed: opened only for a PASS candidate).

## Parameters
Chosen on in-sample average R: **rr=2, weak=weak, poke=0.05** — **FRAGILE**.

| params | IS n | IS avg R |
|---|---|---|
| rr=1, weak=any, poke=0 | 448 | -0.2366 |
| rr=1, weak=any, poke=0.05 | 273 | -0.1739 |
| rr=1, weak=weak, poke=0 | 130 | -0.263 |
| rr=1, weak=weak, poke=0.05 | 84 | -0.1855 |
| rr=1.5, weak=any, poke=0 | 448 | -0.2117 |
| rr=1.5, weak=any, poke=0.05 | 273 | -0.1801 |
| rr=1.5, weak=weak, poke=0 | 130 | -0.1846 |
| rr=1.5, weak=weak, poke=0.05 | 84 | -0.2023 |
| rr=2, weak=any, poke=0 | 448 | -0.1717 |
| rr=2, weak=any, poke=0.05 | 273 | -0.1739 |
| rr=2, weak=weak, poke=0 | 130 | -0.1843 |
| rr=2, weak=weak, poke=0.05 | 84 | -0.1625 |

Neighbours: rr=1.5, weak=weak, poke=0.05 → -0.2023; rr=2, weak=any, poke=0.05 → -0.1739; rr=2, weak=weak, poke=0 → -0.1843.

## Metrics (R after $0.30 spread + slippage; last column at $0.50 spread: avg / total)
| segment | n | /day | win | avg win | avg loss | payoff | expectancy | PF | total | max DD | losing streak | t | $0.50 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| in-sample | 84 | 0.08 | 33.3% | 1.653 | -1.07 | 1.545 | -0.162 | 0.77 | -13.6 | 18.5 | 8 | -1.12 | -0.218 / -18.4 |
| out-of-sample | 50 | 0.08 | 34% | 1.746 | -1.078 | 1.619 | -0.118 | 0.83 | -5.9 | 14.9 | 6 | -0.61 | -0.171 / -8.6 |
| final hold-out | sealed | | | | | | | | | | | | |

Per year (IS + OOS, R): 2019 2 · 2020 -4.2 · 2021 -4.1 · 2022 -7.4 · 2023 5.7 · 2024 -10.7 · 2025 -1.2. Long 56 trades 0.005R avg · short 78 trades -0.254R avg.

## Critic
- **FAIL** — costs x2: OOS avg R at $0.80 a trade: -0.225
- **FAIL** — entry one bar later: OOS avg R: -0.118 (50 trades)
- **FAIL** — without the top 5% winners: OOS avg R without the best 3: -0.249
- **FAIL** — random-entry baseline: p = 0.5215 over 1000 replications (same count, same hours, random day and side)
- **FAIL** — per-year: losing years (IS + OOS): 2020, 2021, 2022, 2024, 2025
- **FAIL** — long vs short: long 56 trades 0.005R avg, short 78 trades -0.254R avg
- pass — look-ahead probe: IS + OOS avg R -0.146 → -0.233 with the inputs one more bar old

## Monte Carlo (10,000 runs on the OOS trades)
- Total R after 250 trades: 5% -65.2 · 50% -29.5 · 95% 6.2
- 95th percentile max drawdown: 71.4R (bootstrap, 250 trades) · 17.9R (the real trades reshuffled)
- P(total R < 0 after 100 trades): 79.7%
- Risk of ruin (equity to 70% within 250 trades): 53.26% at 1% risk · 87.67% at 2% risk

## Red flags
- **fewer than 150 trades** (fatal): 134 trades in IS + OOS
- **expectancy <= 0 at $0.50 spread** (criterion): OOS -0.171R
- **p-value > 0.05** (criterion): p = 0.5215
- **OOS expectancy < 50% of in-sample** (minor): IS -0.162R, OOS -0.118R
- **FRAGILE params** (minor): a neighbour of the chosen parameters loses in-sample
- **one side carrying everything** (minor): long 56 trades 0.005R avg, short 78 trades -0.254R avg
- **dies at double costs** (minor): OOS avg R at $0.80 a trade: -0.225
- **dies with the entry one bar later** (minor): OOS avg R: -0.118 (50 trades)
- **dies without the top 5% winners** (minor): OOS avg R without the best 3: -0.249
- **more than one losing year** (minor): losing years (IS + OOS): 2020, 2021, 2022, 2024, 2025

## Pass bar
- **missed** — OOS expectancy > 0.05R at $0.50 spread: -0.171R
- **missed** — OOS PF >= 1.2: PF 0.83
- **missed** — p <= 0.05: p = 0.5215
- **missed** — 0-1 minor red flags: 7 minor
- **missed** — Monte Carlo P(loss after 100 trades) < 25%: 79.7%

## Verdict: KILL

**Autopsy.** KILL: out of sample it lost (-0.118R a trade). Why: there are too few trades to tell an edge from luck (134 trades in IS + OOS); a realistic spread eats the whole edge (OOS -0.171R); random trades at the same hours do about as well (p = 0.5215); most of the in-sample edge did not carry into 2023–2025 (IS -0.162R, OOS -0.118R); the chosen settings sit on a peak: their neighbours lose (a neighbour of the chosen parameters loses in-sample); only one direction makes money (long 56 trades 0.005R avg, short 78 trades -0.254R avg); doubling the costs makes it lose (OOS avg R at $0.80 a trade: -0.225); fifteen minutes of delay at the entry kill it (OOS avg R: -0.118 (50 trades)); without its few best winners it loses (OOS avg R without the best 3: -0.249); it lost money in more than one year (losing years (IS + OOS): 2020, 2021, 2022, 2024, 2025); it misses "OOS PF >= 1.2" (PF 0.83); it misses "Monte Carlo P(loss after 100 trades) < 25%" (79.7%). What would have to be true: the setup would have to fire at least 150 times in 2019 → mid-2025; the average trade would have to make more than the extra cost; the real trades would have to beat 95% of random ones; the out-of-sample average would have to hold at least half the in-sample one; nearby settings would have to make money too; longs and shorts would both have to pay; the edge per trade would have to be wider than the costs twice over; the edge would have to survive a slightly late fill; the typical trade would have to be profitable, not just the outliers; no more than one year in 2019 → mid-2025 could be a loser; it would have to meet "OOS PF >= 1.2"; it would have to meet "Monte Carlo P(loss after 100 trades) < 25%".
