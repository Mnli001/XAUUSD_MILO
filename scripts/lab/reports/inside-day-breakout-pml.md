# inside-day-breakout-pml: KILL

**Hypothesis.** The inside-day-breakout trades that one L2 logistic model of all 15 methods' 2019–2022 trades (the same features plus the method as a one-hot) rates likely to win, kept above its in-sample threshold, earn more per trade than all of them.

Data 2019-01-01 → 2026-11-24 (hash 695dfe74d4cb4458), definition 2d4e8d710033b18a, run 2026-12-05T09:15:02.620Z. In-sample 2019-01-01 → 2022-12-31, out-of-sample 2023-01-01 → 2025-06-30, final hold-out 2025-07-01 → end (sealed: opened only for a PASS candidate).

## Parameters
Chosen on in-sample average R: **(deployed, no grid)**.

| params | IS n | IS avg R |
|---|---|---|
| (deployed, no grid) | 61 | 0.1505 |

Neighbours: none (single cell).

## Metrics (R after $0.30 spread + slippage; last column at $0.50 spread: avg / total)
| segment | n | /day | win | avg win | avg loss | payoff | expectancy | PF | total | max DD | losing streak | t | $0.50 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| in-sample | 61 | 0.06 | 52.5% | 1.052 | -0.844 | 1.246 | 0.151 | 1.38 | 9.2 | 4 | 4 | 1.07 | 0.128 / 7.8 |
| out-of-sample | 60 | 0.09 | 43.3% | 0.838 | -0.865 | 0.969 | -0.127 | 0.74 | -7.6 | 18.7 | 6 | -1 | -0.146 / -8.8 |
| final hold-out | sealed | | | | | | | | | | | | |

Per year (IS + OOS, R): 2019 0.5 · 2020 2.5 · 2021 5 · 2022 1.5 · 2023 -9 · 2024 -3.8 · 2025 5.8. Long 82 trades 0.09R avg · short 39 trades -0.148R avg.

## Critic
- **FAIL** — costs x2: OOS avg R at $0.80 a trade: -0.165
- **FAIL** — entry one bar later: OOS avg R: -0.1 (60 trades)
- **FAIL** — without the top 5% winners: OOS avg R without the best 3: -0.237
- **FAIL** — random-entry baseline: p = 0.7702 over 1000 replications (same count, same hours, random day and side)
- **FAIL** — per-year: losing years (IS + OOS): 2023, 2024
- **FAIL** — long vs short: long 82 trades 0.09R avg, short 39 trades -0.148R avg
- pass — look-ahead probe: IS + OOS avg R 0.013 → 0.003 with the inputs one more bar old

## Monte Carlo (10,000 runs on the OOS trades)
- Total R after 250 trades: 5% -57.2 · 50% -32 · 95% -5.7
- 95th percentile max drawdown: 60.5R (bootstrap, 250 trades) · 15.8R (the real trades reshuffled)
- P(total R < 0 after 100 trades): 90.2%
- Risk of ruin (equity to 70% within 250 trades): 50.88% at 1% risk · 91.18% at 2% risk

## Red flags
- **fewer than 150 trades** (fatal): 121 trades in IS + OOS
- **expectancy <= 0 at $0.50 spread** (criterion): OOS -0.146R
- **p-value > 0.05** (criterion): p = 0.7702
- **OOS expectancy < 50% of in-sample** (minor): IS 0.151R, OOS -0.127R
- **single-year dependence** (minor): IS + OOS 1.6R, best year 5.8R
- **one side carrying everything** (minor): long 82 trades 0.09R avg, short 39 trades -0.148R avg
- **dies at double costs** (minor): OOS avg R at $0.80 a trade: -0.165
- **dies with the entry one bar later** (minor): OOS avg R: -0.1 (60 trades)
- **dies without the top 5% winners** (minor): OOS avg R without the best 3: -0.237
- **more than one losing year** (minor): losing years (IS + OOS): 2023, 2024

## Pass bar
- **missed** — OOS expectancy > 0.05R at $0.50 spread: -0.146R
- **missed** — OOS PF >= 1.2: PF 0.74
- **missed** — p <= 0.05: p = 0.7702
- **missed** — 0-1 minor red flags: 7 minor
- **missed** — Monte Carlo P(loss after 100 trades) < 25%: 90.2%

## Verdict: KILL

**Autopsy.** KILL: out of sample it lost (-0.127R a trade). Why: there are too few trades to tell an edge from luck (121 trades in IS + OOS); a realistic spread eats the whole edge (OOS -0.146R); random trades at the same hours do about as well (p = 0.7702); most of the in-sample edge did not carry into 2023–2025 (IS 0.151R, OOS -0.127R); one good year carries the whole record (IS + OOS 1.6R, best year 5.8R); only one direction makes money (long 82 trades 0.09R avg, short 39 trades -0.148R avg); doubling the costs makes it lose (OOS avg R at $0.80 a trade: -0.165); fifteen minutes of delay at the entry kill it (OOS avg R: -0.1 (60 trades)); without its few best winners it loses (OOS avg R without the best 3: -0.237); it lost money in more than one year (losing years (IS + OOS): 2023, 2024); it misses "OOS PF >= 1.2" (PF 0.74); it misses "Monte Carlo P(loss after 100 trades) < 25%" (90.2%). What would have to be true: the setup would have to fire at least 150 times in 2019 → mid-2025; the average trade would have to make more than the extra cost; the real trades would have to beat 95% of random ones; the out-of-sample average would have to hold at least half the in-sample one; the other years together would have to be positive; longs and shorts would both have to pay; the edge per trade would have to be wider than the costs twice over; the edge would have to survive a slightly late fill; the typical trade would have to be profitable, not just the outliers; no more than one year in 2019 → mid-2025 could be a loser; it would have to meet "OOS PF >= 1.2"; it would have to meet "Monte Carlo P(loss after 100 trades) < 25%".
