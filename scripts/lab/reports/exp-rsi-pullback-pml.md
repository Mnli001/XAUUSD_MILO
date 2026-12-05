# exp-rsi-pullback-pml: KILL

**Hypothesis.** The exp-rsi-pullback trades that one L2 logistic model of all 15 methods' 2019–2022 trades (the same features plus the method as a one-hot) rates likely to win, kept above its in-sample threshold, earn more per trade than all of them.

Data 2019-01-01 → 2026-11-24 (hash 695dfe74d4cb4458), definition cfc2978c3c977f3c, run 2026-12-05T09:15:01.949Z. In-sample 2019-01-01 → 2022-12-31, out-of-sample 2023-01-01 → 2025-06-30, final hold-out 2025-07-01 → end (sealed: opened only for a PASS candidate).

## Parameters
Chosen on in-sample average R: **(deployed, no grid)**.

| params | IS n | IS avg R |
|---|---|---|
| (deployed, no grid) | 246 | 0.1277 |

Neighbours: none (single cell).

## Metrics (R after $0.30 spread + slippage; last column at $0.50 spread: avg / total)
| segment | n | /day | win | avg win | avg loss | payoff | expectancy | PF | total | max DD | losing streak | t | $0.50 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| in-sample | 246 | 0.24 | 48.4% | 1.309 | -0.979 | 1.337 | 0.128 | 1.25 | 31.4 | 12.9 | 11 | 1.6 | 0.085 / 20.8 |
| out-of-sample | 352 | 0.54 | 42.9% | 1.31 | -0.967 | 1.355 | 0.01 | 1.02 | 3.5 | 15.4 | 9 | 0.15 | -0.026 / -9.2 |
| final hold-out | sealed | | | | | | | | | | | | |

Per year (IS + OOS, R): 2019 -4.9 · 2020 1.9 · 2021 -4.1 · 2022 36.5 · 2023 5.2 · 2024 5.1 · 2025 -12.3. Long 393 trades 0.03R avg · short 205 trades 0.113R avg.

## Critic
- **FAIL** — costs x2: OOS avg R at $0.80 a trade: -0.062
- **FAIL** — entry one bar later: OOS avg R: -0.009 (286 trades)
- **FAIL** — without the top 5% winners: OOS avg R without the best 18: -0.095
- **FAIL** — random-entry baseline: p = 0.1319 over 1000 replications (same count, same hours, random day and side)
- **FAIL** — per-year: losing years (IS + OOS): 2019, 2021, 2025
- pass — long vs short: long 393 trades 0.03R avg, short 205 trades 0.113R avg
- **FAIL** — look-ahead probe: IS + OOS avg R 0.058 → 0.006 with the inputs one more bar old

## Monte Carlo (10,000 runs on the OOS trades)
- Total R after 250 trades: 5% -29.6 · 50% 2.3 · 95% 34.1
- 95th percentile max drawdown: 40.5R (bootstrap, 250 trades) · 35.5R (the real trades reshuffled)
- P(total R < 0 after 100 trades): 47.7%
- Risk of ruin (equity to 70% within 250 trades): 5.97% at 1% risk · 37.29% at 2% risk

## Red flags
- **look-ahead suspicion** (fatal): IS + OOS avg R 0.058 → 0.006 with the inputs one more bar old
- **expectancy <= 0 at $0.50 spread** (criterion): OOS -0.026R
- **p-value > 0.05** (criterion): p = 0.1319
- **OOS expectancy < 50% of in-sample** (minor): IS 0.128R, OOS 0.01R
- **profit from fewer than 10% of trades** (minor): the best 0.6% of OOS trades hold all the net profit
- **single-year dependence** (minor): IS + OOS 34.9R, best year 36.5R
- **dies at double costs** (minor): OOS avg R at $0.80 a trade: -0.062
- **dies with the entry one bar later** (minor): OOS avg R: -0.009 (286 trades)
- **dies without the top 5% winners** (minor): OOS avg R without the best 18: -0.095
- **more than one losing year** (minor): losing years (IS + OOS): 2019, 2021, 2025

## Pass bar
- **missed** — OOS expectancy > 0.05R at $0.50 spread: -0.026R
- **missed** — OOS PF >= 1.2: PF 1.02
- **missed** — p <= 0.05: p = 0.1319
- **missed** — 0-1 minor red flags: 7 minor
- **missed** — Monte Carlo P(loss after 100 trades) < 25%: 47.7%

## Verdict: KILL

**Autopsy.** KILL: out of sample it made 0.01R a trade, not enough to trust. Why: its results collapse when the higher-timeframe inputs are one bar older, a sign it reads the future (IS + OOS avg R 0.058 → 0.006 with the inputs one more bar old); a realistic spread eats the whole edge (OOS -0.026R); random trades at the same hours do about as well (p = 0.1319); most of the in-sample edge did not carry into 2023–2025 (IS 0.128R, OOS 0.01R); the net profit rests on a handful of trades (the best 0.6% of OOS trades hold all the net profit); one good year carries the whole record (IS + OOS 34.9R, best year 36.5R); doubling the costs makes it lose (OOS avg R at $0.80 a trade: -0.062); fifteen minutes of delay at the entry kill it (OOS avg R: -0.009 (286 trades)); without its few best winners it loses (OOS avg R without the best 18: -0.095); it lost money in more than one year (losing years (IS + OOS): 2019, 2021, 2025); it misses "OOS PF >= 1.2" (PF 1.02); it misses "Monte Carlo P(loss after 100 trades) < 25%" (47.7%). What would have to be true: the edge would have to survive one more bar of delay on the trend inputs; the average trade would have to make more than the extra cost; the real trades would have to beat 95% of random ones; the out-of-sample average would have to hold at least half the in-sample one; the profit would have to be spread over more of the trades; the other years together would have to be positive; the edge per trade would have to be wider than the costs twice over; the edge would have to survive a slightly late fill; the typical trade would have to be profitable, not just the outliers; no more than one year in 2019 → mid-2025 could be a loser; it would have to meet "OOS PF >= 1.2"; it would have to meet "Monte Carlo P(loss after 100 trades) < 25%".
