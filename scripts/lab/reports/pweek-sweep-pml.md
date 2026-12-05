# pweek-sweep-pml: KILL

**Hypothesis.** The pweek-sweep trades that one L2 logistic model of all 15 methods' 2019–2022 trades (the same features plus the method as a one-hot) rates likely to win, kept above its in-sample threshold, earn more per trade than all of them.

Data 2019-01-01 → 2026-11-24 (hash 695dfe74d4cb4458), definition 712dd5bbdbbdf442, run 2026-12-05T09:15:02.976Z. In-sample 2019-01-01 → 2022-12-31, out-of-sample 2023-01-01 → 2025-06-30, final hold-out 2025-07-01 → end (sealed: opened only for a PASS candidate).

## Parameters
Chosen on in-sample average R: **(deployed, no grid)**.

| params | IS n | IS avg R |
|---|---|---|
| (deployed, no grid) | 77 | -0.0666 |

Neighbours: none (single cell).

## Metrics (R after $0.30 spread + slippage; last column at $0.50 spread: avg / total)
| segment | n | /day | win | avg win | avg loss | payoff | expectancy | PF | total | max DD | losing streak | t | $0.50 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| in-sample | 77 | 0.07 | 41.6% | 0.751 | -0.648 | 1.159 | -0.067 | 0.82 | -5.1 | 9.8 | 5 | -0.69 | -0.084 / -6.5 |
| out-of-sample | 82 | 0.13 | 39% | 0.628 | -0.648 | 0.969 | -0.15 | 0.62 | -12.3 | 15.9 | 9 | -1.69 | -0.167 / -13.7 |
| final hold-out | sealed | | | | | | | | | | | | |

Per year (IS + OOS, R): 2019 1.6 · 2020 -0.3 · 2021 -2.4 · 2022 -4.1 · 2023 0.3 · 2024 -9.4 · 2025 -3. Long 53 trades -0.109R avg · short 106 trades -0.11R avg.

## Critic
- **FAIL** — costs x2: OOS avg R at $0.80 a trade: -0.184
- **FAIL** — entry one bar later: OOS avg R: -0.136 (74 trades)
- **FAIL** — without the top 5% winners: OOS avg R without the best 5: -0.279
- **FAIL** — random-entry baseline: p = 0.9231 over 1000 replications (same count, same hours, random day and side)
- **FAIL** — per-year: losing years (IS + OOS): 2020, 2021, 2022, 2024, 2025
- **FAIL** — long vs short: long 53 trades -0.109R avg, short 106 trades -0.11R avg
- pass — look-ahead probe: IS + OOS avg R -0.11 → -0.087 with the inputs one more bar old

## Monte Carlo (10,000 runs on the OOS trades)
- Total R after 250 trades: 5% -58.1 · 50% -37.8 · 95% -16.7
- 95th percentile max drawdown: 60.2R (bootstrap, 250 trades) · 18.6R (the real trades reshuffled)
- P(total R < 0 after 100 trades): 96.8%
- Risk of ruin (equity to 70% within 250 trades): 64.64% at 1% risk · 97.26% at 2% risk

## Red flags
- **expectancy <= 0 at $0.50 spread** (criterion): OOS -0.167R
- **p-value > 0.05** (criterion): p = 0.9231
- **OOS expectancy < 50% of in-sample** (minor): IS -0.067R, OOS -0.15R
- **one side carrying everything** (minor): long 53 trades -0.109R avg, short 106 trades -0.11R avg
- **dies at double costs** (minor): OOS avg R at $0.80 a trade: -0.184
- **dies with the entry one bar later** (minor): OOS avg R: -0.136 (74 trades)
- **dies without the top 5% winners** (minor): OOS avg R without the best 5: -0.279
- **more than one losing year** (minor): losing years (IS + OOS): 2020, 2021, 2022, 2024, 2025

## Pass bar
- **missed** — OOS expectancy > 0.05R at $0.50 spread: -0.167R
- **missed** — OOS PF >= 1.2: PF 0.62
- **missed** — p <= 0.05: p = 0.9231
- **missed** — 0-1 minor red flags: 6 minor
- **missed** — Monte Carlo P(loss after 100 trades) < 25%: 96.8%

## Verdict: KILL

**Autopsy.** KILL: out of sample it lost (-0.15R a trade). Why: a realistic spread eats the whole edge (OOS -0.167R); random trades at the same hours do about as well (p = 0.9231); most of the in-sample edge did not carry into 2023–2025 (IS -0.067R, OOS -0.15R); only one direction makes money (long 53 trades -0.109R avg, short 106 trades -0.11R avg); doubling the costs makes it lose (OOS avg R at $0.80 a trade: -0.184); fifteen minutes of delay at the entry kill it (OOS avg R: -0.136 (74 trades)); without its few best winners it loses (OOS avg R without the best 5: -0.279); it lost money in more than one year (losing years (IS + OOS): 2020, 2021, 2022, 2024, 2025); it misses "OOS PF >= 1.2" (PF 0.62); it misses "Monte Carlo P(loss after 100 trades) < 25%" (96.8%). What would have to be true: the average trade would have to make more than the extra cost; the real trades would have to beat 95% of random ones; the out-of-sample average would have to hold at least half the in-sample one; longs and shorts would both have to pay; the edge per trade would have to be wider than the costs twice over; the edge would have to survive a slightly late fill; the typical trade would have to be profitable, not just the outliers; no more than one year in 2019 → mid-2025 could be a loser; it would have to meet "OOS PF >= 1.2"; it would have to meet "Monte Carlo P(loss after 100 trades) < 25%".
