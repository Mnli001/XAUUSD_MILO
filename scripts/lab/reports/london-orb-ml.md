# london-orb-ml: KILL

**Hypothesis.** The london-orb trades that an L2 logistic model of its own 2019–2022 trades (trend, volatility, range, stop, time, distance to yesterday's and the week's levels, 5-day return, its last 10 closed trades, spread to stop) rates likely to win, kept above the in-sample threshold, earn more per trade than all of them.

Data 2019-01-01 → 2026-11-24 (hash 695dfe74d4cb4458), definition 50815df49071de75, run 2026-12-05T09:14:46.486Z. In-sample 2019-01-01 → 2022-12-31, out-of-sample 2023-01-01 → 2025-06-30, final hold-out 2025-07-01 → end (sealed: opened only for a PASS candidate).

## Parameters
Chosen on in-sample average R: **(deployed, no grid)**.

| params | IS n | IS avg R |
|---|---|---|
| (deployed, no grid) | 114 | 0.2108 |

Neighbours: none (single cell).

## Metrics (R after $0.30 spread + slippage; last column at $0.50 spread: avg / total)
| segment | n | /day | win | avg win | avg loss | payoff | expectancy | PF | total | max DD | losing streak | t | $0.50 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| in-sample | 114 | 0.11 | 48.2% | 1.479 | -0.971 | 1.523 | 0.211 | 1.42 | 24 | 7.2 | 5 | 1.6 | 0.182 / 20.8 |
| out-of-sample | 105 | 0.16 | 32.4% | 1.908 | -1.019 | 1.872 | -0.071 | 0.9 | -7.5 | 23.8 | 9 | -0.48 | -0.099 / -10.4 |
| final hold-out | sealed | | | | | | | | | | | | |

Per year (IS + OOS, R): 2019 -2.2 · 2020 2.3 · 2021 10.5 · 2022 12.7 · 2023 -8.8 · 2024 -11 · 2025 12.4. Long 118 trades 0.095R avg · short 101 trades 0.052R avg.

## Critic
- **FAIL** — costs x2: OOS avg R at $0.80 a trade: -0.126
- **FAIL** — entry one bar later: OOS avg R: -0.04 (101 trades)
- **FAIL** — without the top 5% winners: OOS avg R without the best 6: -0.255
- **FAIL** — random-entry baseline: p = 0.5145 over 1000 replications (same count, same hours, random day and side)
- **FAIL** — per-year: losing years (IS + OOS): 2019, 2023, 2024
- pass — long vs short: long 118 trades 0.095R avg, short 101 trades 0.052R avg
- pass — look-ahead probe: IS + OOS avg R 0.075 → 0.027 with the inputs one more bar old

## Monte Carlo (10,000 runs on the OOS trades)
- Total R after 250 trades: 5% -56.5 · 50% -18.4 · 95% 21.3
- 95th percentile max drawdown: 65R (bootstrap, 250 trades) · 27.9R (the real trades reshuffled)
- P(total R < 0 after 100 trades): 68.7%
- Risk of ruin (equity to 70% within 250 trades): 37.66% at 1% risk · 76.72% at 2% risk

## Red flags
- **expectancy <= 0 at $0.50 spread** (criterion): OOS -0.099R
- **p-value > 0.05** (criterion): p = 0.5145
- **OOS expectancy < 50% of in-sample** (minor): IS 0.211R, OOS -0.071R
- **dies at double costs** (minor): OOS avg R at $0.80 a trade: -0.126
- **dies with the entry one bar later** (minor): OOS avg R: -0.04 (101 trades)
- **dies without the top 5% winners** (minor): OOS avg R without the best 6: -0.255
- **more than one losing year** (minor): losing years (IS + OOS): 2019, 2023, 2024

## Pass bar
- **missed** — OOS expectancy > 0.05R at $0.50 spread: -0.099R
- **missed** — OOS PF >= 1.2: PF 0.9
- **missed** — p <= 0.05: p = 0.5145
- **missed** — 0-1 minor red flags: 5 minor
- **missed** — Monte Carlo P(loss after 100 trades) < 25%: 68.7%

## Verdict: KILL

**Autopsy.** KILL: out of sample it lost (-0.071R a trade). Why: a realistic spread eats the whole edge (OOS -0.099R); random trades at the same hours do about as well (p = 0.5145); most of the in-sample edge did not carry into 2023–2025 (IS 0.211R, OOS -0.071R); doubling the costs makes it lose (OOS avg R at $0.80 a trade: -0.126); fifteen minutes of delay at the entry kill it (OOS avg R: -0.04 (101 trades)); without its few best winners it loses (OOS avg R without the best 6: -0.255); it lost money in more than one year (losing years (IS + OOS): 2019, 2023, 2024); it misses "OOS PF >= 1.2" (PF 0.9); it misses "Monte Carlo P(loss after 100 trades) < 25%" (68.7%). What would have to be true: the average trade would have to make more than the extra cost; the real trades would have to beat 95% of random ones; the out-of-sample average would have to hold at least half the in-sample one; the edge per trade would have to be wider than the costs twice over; the edge would have to survive a slightly late fill; the typical trade would have to be profitable, not just the outliers; no more than one year in 2019 → mid-2025 could be a loser; it would have to meet "OOS PF >= 1.2"; it would have to meet "Monte Carlo P(loss after 100 trades) < 25%".
