# london-orb: KILL

**Hypothesis.** The first 15-minute close beyond the 07:00–08:00 UTC London opening range, 08:00–11:00 UTC in the daily trend's direction, reaches its target before its stop often enough to pay.

Data 2019-01-01 → 2026-11-24 (hash 695dfe74d4cb4458), definition 60a46449d4de875e, run 2026-12-05T07:24:20.509Z. In-sample 2019-01-01 → 2022-12-31, out-of-sample 2023-01-01 → 2025-06-30, final hold-out 2025-07-01 → end (sealed: opened only for a PASS candidate).

## Parameters
Chosen on in-sample average R: **rr=3, stop=edge, trend=both** — **FRAGILE**.

| params | IS n | IS avg R |
|---|---|---|
| rr=1.5, stop=edge, trend=daily | 369 | -0.0754 |
| rr=1.5, stop=edge, trend=both | 284 | -0.0238 |
| rr=1.5, stop=mid, trend=daily | 367 | -0.1063 |
| rr=1.5, stop=mid, trend=both | 284 | -0.0619 |
| rr=2, stop=edge, trend=daily | 369 | -0.0629 |
| rr=2, stop=edge, trend=both | 284 | -0.0363 |
| rr=2, stop=mid, trend=daily | 367 | -0.1007 |
| rr=2, stop=mid, trend=both | 284 | -0.0152 |
| rr=3, stop=edge, trend=daily | 369 | -0.0408 |
| rr=3, stop=edge, trend=both | 284 | 0.0225 |
| rr=3, stop=mid, trend=daily | 367 | -0.0843 |
| rr=3, stop=mid, trend=both | 284 | 0.0139 |

Neighbours: rr=2, stop=edge, trend=both → -0.0363; rr=3, stop=mid, trend=both → 0.0139; rr=3, stop=edge, trend=daily → -0.0408.

## Metrics (R after $0.30 spread + slippage; last column at $0.50 spread: avg / total)
| segment | n | /day | win | avg win | avg loss | payoff | expectancy | PF | total | max DD | losing streak | t | $0.50 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| in-sample | 284 | 0.27 | 38% | 1.767 | -1.048 | 1.686 | 0.022 | 1.03 | 6.4 | 20.6 | 11 | 0.25 | -0.018 / -5 |
| out-of-sample | 235 | 0.36 | 27.2% | 2.082 | -1.035 | 2.012 | -0.186 | 0.75 | -43.7 | 48.8 | 12 | -1.91 | -0.222 / -52.1 |
| final hold-out | sealed | | | | | | | | | | | | |

Per year (IS + OOS, R): 2019 0.8 · 2020 -17.2 · 2021 12.9 · 2022 8.2 · 2023 -14.2 · 2024 -32.5 · 2025 2.2. Long 340 trades -0.107R avg · short 179 trades -0.006R avg.

## Critic
- **FAIL** — costs x2: OOS avg R at $0.80 a trade: -0.257
- **FAIL** — entry one bar later: OOS avg R: -0.186 (235 trades)
- **FAIL** — without the top 5% winners: OOS avg R without the best 12: -0.355
- **FAIL** — random-entry baseline: p = 0.8691 over 1000 replications (same count, same hours, random day and side)
- **FAIL** — per-year: losing years (IS + OOS): 2020, 2023, 2024
- **FAIL** — long vs short: long 340 trades -0.107R avg, short 179 trades -0.006R avg
- pass — look-ahead probe: IS + OOS avg R -0.072 → -0.101 with the inputs one more bar old

## Monte Carlo (10,000 runs on the OOS trades)
- Total R after 250 trades: 5% -84.4 · 50% -47 · 95% -7.8
- 95th percentile max drawdown: 89.6R (bootstrap, 250 trades) · 63.7R (the real trades reshuffled)
- P(total R < 0 after 100 trades): 89.7%
- Risk of ruin (equity to 70% within 250 trades): 80.61% at 1% risk · 96.87% at 2% risk

## Red flags
- **expectancy <= 0 at $0.50 spread** (criterion): OOS -0.222R
- **p-value > 0.05** (criterion): p = 0.8691
- **OOS expectancy < 50% of in-sample** (minor): IS 0.022R, OOS -0.186R
- **FRAGILE params** (minor): a neighbour of the chosen parameters loses in-sample
- **one side carrying everything** (minor): long 340 trades -0.107R avg, short 179 trades -0.006R avg
- **dies at double costs** (minor): OOS avg R at $0.80 a trade: -0.257
- **dies with the entry one bar later** (minor): OOS avg R: -0.186 (235 trades)
- **dies without the top 5% winners** (minor): OOS avg R without the best 12: -0.355
- **more than one losing year** (minor): losing years (IS + OOS): 2020, 2023, 2024

## Pass bar
- **missed** — OOS expectancy > 0.05R at $0.50 spread: -0.222R
- **missed** — OOS PF >= 1.2: PF 0.75
- **missed** — p <= 0.05: p = 0.8691
- **missed** — 0-1 minor red flags: 7 minor
- **missed** — Monte Carlo P(loss after 100 trades) < 25%: 89.7%

## Verdict: KILL

**Autopsy.** KILL: out of sample it lost (-0.186R a trade). Why: a realistic spread eats the whole edge (OOS -0.222R); random trades at the same hours do about as well (p = 0.8691); most of the in-sample edge did not carry into 2023–2025 (IS 0.022R, OOS -0.186R); the chosen settings sit on a peak: their neighbours lose (a neighbour of the chosen parameters loses in-sample); only one direction makes money (long 340 trades -0.107R avg, short 179 trades -0.006R avg); doubling the costs makes it lose (OOS avg R at $0.80 a trade: -0.257); fifteen minutes of delay at the entry kill it (OOS avg R: -0.186 (235 trades)); without its few best winners it loses (OOS avg R without the best 12: -0.355); it lost money in more than one year (losing years (IS + OOS): 2020, 2023, 2024); it misses "OOS PF >= 1.2" (PF 0.75); it misses "Monte Carlo P(loss after 100 trades) < 25%" (89.7%). What would have to be true: the average trade would have to make more than the extra cost; the real trades would have to beat 95% of random ones; the out-of-sample average would have to hold at least half the in-sample one; nearby settings would have to make money too; longs and shorts would both have to pay; the edge per trade would have to be wider than the costs twice over; the edge would have to survive a slightly late fill; the typical trade would have to be profitable, not just the outliers; no more than one year in 2019 → mid-2025 could be a loser; it would have to meet "OOS PF >= 1.2"; it would have to meet "Monte Carlo P(loss after 100 trades) < 25%".
