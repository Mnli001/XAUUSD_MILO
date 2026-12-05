# pweek-sweep: KILL

**Hypothesis.** When price runs beyond last week's high or low and the same 15-minute bar closes back inside (07:00–18:00 UTC), the sweep fails and price reverses far enough to pay.

Data 2019-01-01 → 2026-11-24 (hash 695dfe74d4cb4458), definition fedec3de361646b3, run 2026-12-05T07:24:33.133Z. In-sample 2019-01-01 → 2022-12-31, out-of-sample 2023-01-01 → 2025-06-30, final hold-out 2025-07-01 → end (sealed: opened only for a PASS candidate).

## Parameters
Chosen on in-sample average R: **rr=2, poke=0** — **FRAGILE**.

| params | IS n | IS avg R |
|---|---|---|
| rr=1, poke=0 | 233 | -0.1419 |
| rr=1, poke=0.1 | 103 | -0.1745 |
| rr=2, poke=0 | 233 | -0.1343 |
| rr=2, poke=0.1 | 103 | -0.2094 |
| rr=3, poke=0 | 233 | -0.1581 |
| rr=3, poke=0.1 | 103 | -0.1895 |

Neighbours: rr=1, poke=0 → -0.1419; rr=3, poke=0 → -0.1581; rr=2, poke=0.1 → -0.2094.

## Metrics (R after $0.30 spread + slippage; last column at $0.50 spread: avg / total)
| segment | n | /day | win | avg win | avg loss | payoff | expectancy | PF | total | max DD | losing streak | t | $0.50 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| in-sample | 233 | 0.22 | 38.6% | 1.074 | -0.895 | 1.2 | -0.134 | 0.76 | -31.3 | 40.7 | 7 | -1.87 | -0.175 / -40.8 |
| out-of-sample | 179 | 0.27 | 40.8% | 1.092 | -0.849 | 1.287 | -0.057 | 0.89 | -10.2 | 17.7 | 9 | -0.68 | -0.091 / -16.3 |
| final hold-out | sealed | | | | | | | | | | | | |

Per year (IS + OOS, R): 2019 -4.9 · 2020 0.4 · 2021 2.2 · 2022 -29.3 · 2023 -4.5 · 2024 4.4 · 2025 -10.2. Long 174 trades -0.135R avg · short 238 trades -0.075R avg.

## Critic
- **FAIL** — costs x2: OOS avg R at $0.80 a trade: -0.125
- **FAIL** — entry one bar later: OOS avg R: -0.056 (179 trades)
- **FAIL** — without the top 5% winners: OOS avg R without the best 9: -0.164
- **FAIL** — random-entry baseline: p = 0.4555 over 1000 replications (same count, same hours, random day and side)
- **FAIL** — per-year: losing years (IS + OOS): 2019, 2022, 2023, 2025
- **FAIL** — long vs short: long 174 trades -0.135R avg, short 238 trades -0.075R avg
- pass — look-ahead probe: IS + OOS avg R -0.101 → -0.104 with the inputs one more bar old

## Monte Carlo (10,000 runs on the OOS trades)
- Total R after 250 trades: 5% -44 · 50% -14.4 · 95% 15
- 95th percentile max drawdown: 50R (bootstrap, 250 trades) · 28.7R (the real trades reshuffled)
- P(total R < 0 after 100 trades): 69.8%
- Risk of ruin (equity to 70% within 250 trades): 19.40% at 1% risk · 64.45% at 2% risk

## Red flags
- **expectancy <= 0 at $0.50 spread** (criterion): OOS -0.091R
- **p-value > 0.05** (criterion): p = 0.4555
- **OOS expectancy < 50% of in-sample** (minor): IS -0.134R, OOS -0.057R
- **FRAGILE params** (minor): a neighbour of the chosen parameters loses in-sample
- **one side carrying everything** (minor): long 174 trades -0.135R avg, short 238 trades -0.075R avg
- **dies at double costs** (minor): OOS avg R at $0.80 a trade: -0.125
- **dies with the entry one bar later** (minor): OOS avg R: -0.056 (179 trades)
- **dies without the top 5% winners** (minor): OOS avg R without the best 9: -0.164
- **more than one losing year** (minor): losing years (IS + OOS): 2019, 2022, 2023, 2025

## Pass bar
- **missed** — OOS expectancy > 0.05R at $0.50 spread: -0.091R
- **missed** — OOS PF >= 1.2: PF 0.89
- **missed** — p <= 0.05: p = 0.4555
- **missed** — 0-1 minor red flags: 7 minor
- **missed** — Monte Carlo P(loss after 100 trades) < 25%: 69.8%

## Verdict: KILL

**Autopsy.** KILL: out of sample it lost (-0.057R a trade). Why: a realistic spread eats the whole edge (OOS -0.091R); random trades at the same hours do about as well (p = 0.4555); most of the in-sample edge did not carry into 2023–2025 (IS -0.134R, OOS -0.057R); the chosen settings sit on a peak: their neighbours lose (a neighbour of the chosen parameters loses in-sample); only one direction makes money (long 174 trades -0.135R avg, short 238 trades -0.075R avg); doubling the costs makes it lose (OOS avg R at $0.80 a trade: -0.125); fifteen minutes of delay at the entry kill it (OOS avg R: -0.056 (179 trades)); without its few best winners it loses (OOS avg R without the best 9: -0.164); it lost money in more than one year (losing years (IS + OOS): 2019, 2022, 2023, 2025); it misses "OOS PF >= 1.2" (PF 0.89); it misses "Monte Carlo P(loss after 100 trades) < 25%" (69.8%). What would have to be true: the average trade would have to make more than the extra cost; the real trades would have to beat 95% of random ones; the out-of-sample average would have to hold at least half the in-sample one; nearby settings would have to make money too; longs and shorts would both have to pay; the edge per trade would have to be wider than the costs twice over; the edge would have to survive a slightly late fill; the typical trade would have to be profitable, not just the outliers; no more than one year in 2019 → mid-2025 could be a loser; it would have to meet "OOS PF >= 1.2"; it would have to meet "Monte Carlo P(loss after 100 trades) < 25%".
