# inside-day-breakout: KILL

**Hypothesis.** After an inside day, the first 15-minute close beyond that day's high or low (07:00–17:00 UTC) starts a range expansion that reaches its target before the stop at the inside day's middle.

Data 2019-01-01 → 2026-11-24 (hash 695dfe74d4cb4458), definition 041c9a3e67381bb8, run 2026-12-05T07:24:29.385Z. In-sample 2019-01-01 → 2022-12-31, out-of-sample 2023-01-01 → 2025-06-30, final hold-out 2025-07-01 → end (sealed: opened only for a PASS candidate).

## Parameters
Chosen on in-sample average R: **rr=2, trend=daily**.

| params | IS n | IS avg R |
|---|---|---|
| rr=1, trend=none | 107 | 0.0193 |
| rr=1, trend=daily | 62 | 0.0392 |
| rr=1.5, trend=none | 107 | 0.0322 |
| rr=1.5, trend=daily | 62 | 0.0822 |
| rr=2, trend=none | 107 | 0.0732 |
| rr=2, trend=daily | 62 | 0.1292 |

Neighbours: rr=1.5, trend=daily → 0.0822; rr=2, trend=none → 0.0732.

## Metrics (R after $0.30 spread + slippage; last column at $0.50 spread: avg / total)
| segment | n | /day | win | avg win | avg loss | payoff | expectancy | PF | total | max DD | losing streak | t | $0.50 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| in-sample | 62 | 0.06 | 51.6% | 1.052 | -0.855 | 1.23 | 0.129 | 1.31 | 8 | 4 | 4 | 0.92 | 0.106 / 6.6 |
| out-of-sample | 61 | 0.09 | 44.3% | 0.827 | -0.865 | 0.957 | -0.116 | 0.76 | -7.1 | 18.7 | 6 | -0.92 | -0.135 / -8.2 |
| final hold-out | sealed | | | | | | | | | | | | |

Per year (IS + OOS, R): 2019 0.5 · 2020 1.3 · 2021 5 · 2022 1.5 · 2023 -9 · 2024 -3.8 · 2025 6.3. Long 84 trades 0.08R avg · short 39 trades -0.148R avg.

## Critic
- **FAIL** — costs x2: OOS avg R at $0.80 a trade: -0.153
- **FAIL** — entry one bar later: OOS avg R: -0.115 (61 trades)
- **FAIL** — without the top 5% winners: OOS avg R without the best 4: -0.262
- **FAIL** — random-entry baseline: p = 0.7542 over 1000 replications (same count, same hours, random day and side)
- **FAIL** — per-year: losing years (IS + OOS): 2023, 2024
- **FAIL** — long vs short: long 84 trades 0.08R avg, short 39 trades -0.148R avg
- pass — look-ahead probe: IS + OOS avg R 0.008 → -0.007 with the inputs one more bar old

## Monte Carlo (10,000 runs on the OOS trades)
- Total R after 250 trades: 5% -54 · 50% -28.8 · 95% -2.7
- 95th percentile max drawdown: 57.9R (bootstrap, 250 trades) · 15.4R (the real trades reshuffled)
- P(total R < 0 after 100 trades): 88.1%
- Risk of ruin (equity to 70% within 250 trades): 43.70% at 1% risk · 87.64% at 2% risk

## Red flags
- **fewer than 150 trades** (fatal): 123 trades in IS + OOS
- **expectancy <= 0 at $0.50 spread** (criterion): OOS -0.135R
- **p-value > 0.05** (criterion): p = 0.7542
- **OOS expectancy < 50% of in-sample** (minor): IS 0.129R, OOS -0.116R
- **single-year dependence** (minor): IS + OOS 1R, best year 6.3R
- **one side carrying everything** (minor): long 84 trades 0.08R avg, short 39 trades -0.148R avg
- **dies at double costs** (minor): OOS avg R at $0.80 a trade: -0.153
- **dies with the entry one bar later** (minor): OOS avg R: -0.115 (61 trades)
- **dies without the top 5% winners** (minor): OOS avg R without the best 4: -0.262
- **more than one losing year** (minor): losing years (IS + OOS): 2023, 2024

## Pass bar
- **missed** — OOS expectancy > 0.05R at $0.50 spread: -0.135R
- **missed** — OOS PF >= 1.2: PF 0.76
- **missed** — p <= 0.05: p = 0.7542
- **missed** — 0-1 minor red flags: 7 minor
- **missed** — Monte Carlo P(loss after 100 trades) < 25%: 88.1%

## Verdict: KILL

**Autopsy.** KILL: out of sample it lost (-0.116R a trade). Why: there are too few trades to tell an edge from luck (123 trades in IS + OOS); a realistic spread eats the whole edge (OOS -0.135R); random trades at the same hours do about as well (p = 0.7542); most of the in-sample edge did not carry into 2023–2025 (IS 0.129R, OOS -0.116R); one good year carries the whole record (IS + OOS 1R, best year 6.3R); only one direction makes money (long 84 trades 0.08R avg, short 39 trades -0.148R avg); doubling the costs makes it lose (OOS avg R at $0.80 a trade: -0.153); fifteen minutes of delay at the entry kill it (OOS avg R: -0.115 (61 trades)); without its few best winners it loses (OOS avg R without the best 4: -0.262); it lost money in more than one year (losing years (IS + OOS): 2023, 2024); it misses "OOS PF >= 1.2" (PF 0.76); it misses "Monte Carlo P(loss after 100 trades) < 25%" (88.1%). What would have to be true: the setup would have to fire at least 150 times in 2019 → mid-2025; the average trade would have to make more than the extra cost; the real trades would have to beat 95% of random ones; the out-of-sample average would have to hold at least half the in-sample one; the other years together would have to be positive; longs and shorts would both have to pay; the edge per trade would have to be wider than the costs twice over; the edge would have to survive a slightly late fill; the typical trade would have to be profitable, not just the outliers; no more than one year in 2019 → mid-2025 could be a loser; it would have to meet "OOS PF >= 1.2"; it would have to meet "Monte Carlo P(loss after 100 trades) < 25%".
