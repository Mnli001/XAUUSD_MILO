# nr7-breakout: KILL

**Hypothesis.** After the narrowest UTC day of the last seven (NR7), the first 15-minute close beyond that day's high or low (07:00–17:00 UTC) starts a trend move that reaches its target before the stop at the NR7 day's middle.

Data 2019-01-01 → 2026-11-24 (hash 695dfe74d4cb4458), definition 90e75ae976f2cb44, run 2026-12-05T07:24:31.342Z. In-sample 2019-01-01 → 2022-12-31, out-of-sample 2023-01-01 → 2025-06-30, final hold-out 2025-07-01 → end (sealed: opened only for a PASS candidate).

## Parameters
Chosen on in-sample average R: **rr=3, trend=none**.

| params | IS n | IS avg R |
|---|---|---|
| rr=1.5, trend=none | 116 | 0.0409 |
| rr=1.5, trend=daily | 61 | -0.0163 |
| rr=2, trend=none | 116 | 0.0551 |
| rr=2, trend=daily | 61 | 0.0403 |
| rr=3, trend=none | 116 | 0.1303 |
| rr=3, trend=daily | 61 | 0.0913 |

Neighbours: rr=2, trend=none → 0.0551; rr=3, trend=daily → 0.0913.

## Metrics (R after $0.30 spread + slippage; last column at $0.50 spread: avg / total)
| segment | n | /day | win | avg win | avg loss | payoff | expectancy | PF | total | max DD | losing streak | t | $0.50 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| in-sample | 116 | 0.11 | 44% | 1.378 | -0.849 | 1.624 | 0.13 | 1.27 | 15.1 | 7.9 | 5 | 1.05 | 0.106 / 12.3 |
| out-of-sample | 80 | 0.12 | 41.3% | 0.948 | -0.899 | 1.054 | -0.137 | 0.74 | -11 | 18.3 | 5 | -1.16 | -0.156 / -12.5 |
| final hold-out | sealed | | | | | | | | | | | | |

Per year (IS + OOS, R): 2019 -2.8 · 2020 13 · 2021 -0.8 · 2022 6 · 2023 -8.4 · 2024 -3.6 · 2025 1.7. Long 109 trades -0.016R avg · short 87 trades 0.067R avg.

## Critic
- **FAIL** — costs x2: OOS avg R at $0.80 a trade: -0.176
- **FAIL** — entry one bar later: OOS avg R: -0.137 (80 trades)
- **FAIL** — without the top 5% winners: OOS avg R without the best 4: -0.277
- **FAIL** — random-entry baseline: p = 0.7982 over 1000 replications (same count, same hours, random day and side)
- **FAIL** — per-year: losing years (IS + OOS): 2019, 2021, 2023, 2024
- **FAIL** — long vs short: long 109 trades -0.016R avg, short 87 trades 0.067R avg
- pass — look-ahead probe: IS + OOS avg R 0.021 → 0.021 with the inputs one more bar old

## Monte Carlo (10,000 runs on the OOS trades)
- Total R after 250 trades: 5% -62 · 50% -34.7 · 95% -7
- 95th percentile max drawdown: 65.4R (bootstrap, 250 trades) · 20.5R (the real trades reshuffled)
- P(total R < 0 after 100 trades): 90.9%
- Risk of ruin (equity to 70% within 250 trades): 58.36% at 1% risk · 92.80% at 2% risk

## Red flags
- **expectancy <= 0 at $0.50 spread** (criterion): OOS -0.156R
- **p-value > 0.05** (criterion): p = 0.7982
- **OOS expectancy < 50% of in-sample** (minor): IS 0.13R, OOS -0.137R
- **single-year dependence** (minor): IS + OOS 4.1R, best year 13R
- **one side carrying everything** (minor): long 109 trades -0.016R avg, short 87 trades 0.067R avg
- **dies at double costs** (minor): OOS avg R at $0.80 a trade: -0.176
- **dies with the entry one bar later** (minor): OOS avg R: -0.137 (80 trades)
- **dies without the top 5% winners** (minor): OOS avg R without the best 4: -0.277
- **more than one losing year** (minor): losing years (IS + OOS): 2019, 2021, 2023, 2024

## Pass bar
- **missed** — OOS expectancy > 0.05R at $0.50 spread: -0.156R
- **missed** — OOS PF >= 1.2: PF 0.74
- **missed** — p <= 0.05: p = 0.7982
- **missed** — 0-1 minor red flags: 7 minor
- **missed** — Monte Carlo P(loss after 100 trades) < 25%: 90.9%

## Verdict: KILL

**Autopsy.** KILL: out of sample it lost (-0.137R a trade). Why: a realistic spread eats the whole edge (OOS -0.156R); random trades at the same hours do about as well (p = 0.7982); most of the in-sample edge did not carry into 2023–2025 (IS 0.13R, OOS -0.137R); one good year carries the whole record (IS + OOS 4.1R, best year 13R); only one direction makes money (long 109 trades -0.016R avg, short 87 trades 0.067R avg); doubling the costs makes it lose (OOS avg R at $0.80 a trade: -0.176); fifteen minutes of delay at the entry kill it (OOS avg R: -0.137 (80 trades)); without its few best winners it loses (OOS avg R without the best 4: -0.277); it lost money in more than one year (losing years (IS + OOS): 2019, 2021, 2023, 2024); it misses "OOS PF >= 1.2" (PF 0.74); it misses "Monte Carlo P(loss after 100 trades) < 25%" (90.9%). What would have to be true: the average trade would have to make more than the extra cost; the real trades would have to beat 95% of random ones; the out-of-sample average would have to hold at least half the in-sample one; the other years together would have to be positive; longs and shorts would both have to pay; the edge per trade would have to be wider than the costs twice over; the edge would have to survive a slightly late fill; the typical trade would have to be profitable, not just the outliers; no more than one year in 2019 → mid-2025 could be a loser; it would have to meet "OOS PF >= 1.2"; it would have to meet "Monte Carlo P(loss after 100 trades) < 25%".
