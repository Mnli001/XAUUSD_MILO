# exp-smc-ob-pml: KILL

**Hypothesis.** The exp-smc-ob trades that one L2 logistic model of all 15 methods' 2019–2022 trades (the same features plus the method as a one-hot) rates likely to win, kept above its in-sample threshold, earn more per trade than all of them.

Data 2019-01-01 → 2026-11-24 (hash 695dfe74d4cb4458), definition d6a30c9494e91f35, run 2026-12-05T09:15:01.561Z. In-sample 2019-01-01 → 2022-12-31, out-of-sample 2023-01-01 → 2025-06-30, final hold-out 2025-07-01 → end (sealed: opened only for a PASS candidate).

## Parameters
Chosen on in-sample average R: **(deployed, no grid)**.

| params | IS n | IS avg R |
|---|---|---|
| (deployed, no grid) | 53 | 0.48 |

Neighbours: none (single cell).

## Metrics (R after $0.30 spread + slippage; last column at $0.50 spread: avg / total)
| segment | n | /day | win | avg win | avg loss | payoff | expectancy | PF | total | max DD | losing streak | t | $0.50 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| in-sample | 53 | 0.05 | 60.4% | 1.163 | -0.562 | 2.072 | 0.48 | 3.16 | 25.4 | 3.6 | 3 | 2.89 | 0.455 / 24.1 |
| out-of-sample | 63 | 0.1 | 50.8% | 0.877 | -0.663 | 1.323 | 0.119 | 1.37 | 7.5 | 4.9 | 3 | 0.93 | 0.097 / 6.1 |
| final hold-out | sealed | | | | | | | | | | | | |

Per year (IS + OOS, R): 2019 -0.8 · 2020 2.1 · 2021 5.1 · 2022 18.8 · 2023 3.4 · 2024 7.1 · 2025 -3. Long 69 trades 0.315R avg · short 47 trades 0.239R avg.

## Critic
- pass — costs x2: OOS avg R at $0.80 a trade: 0.075
- pass — entry one bar later: OOS avg R: 0.177 (56 trades)
- **FAIL** — without the top 5% winners: OOS avg R without the best 4: -0.053
- **FAIL** — random-entry baseline: p = 0.1089 over 1000 replications (same count, same hours, random day and side)
- **FAIL** — per-year: losing years (IS + OOS): 2019, 2025
- pass — long vs short: long 69 trades 0.315R avg, short 47 trades 0.239R avg
- pass — look-ahead probe: IS + OOS avg R 0.284 → 0.224 with the inputs one more bar old

## Monte Carlo (10,000 runs on the OOS trades)
- Total R after 250 trades: 5% 4.5 · 50% 30 · 95% 56.2
- 95th percentile max drawdown: 17.2R (bootstrap, 250 trades) · 8.4R (the real trades reshuffled)
- P(total R < 0 after 100 trades): 11.2%
- Risk of ruin (equity to 70% within 250 trades): 0.00% at 1% risk · 0.95% at 2% risk

## Red flags
- **fewer than 150 trades** (fatal): 116 trades in IS + OOS
- **p-value > 0.05** (criterion): p = 0.1089
- **OOS expectancy < 50% of in-sample** (minor): IS 0.48R, OOS 0.119R
- **profit from fewer than 10% of trades** (minor): the best 4.8% of OOS trades hold all the net profit
- **dies without the top 5% winners** (minor): OOS avg R without the best 4: -0.053
- **more than one losing year** (minor): losing years (IS + OOS): 2019, 2025

## Pass bar
- met — OOS expectancy > 0.05R at $0.50 spread: 0.097R
- met — OOS PF >= 1.2: PF 1.37
- **missed** — p <= 0.05: p = 0.1089
- **missed** — 0-1 minor red flags: 4 minor
- met — Monte Carlo P(loss after 100 trades) < 25%: 11.2%

## Verdict: KILL

**Autopsy.** KILL: out of sample it made 0.119R a trade, not enough to trust. Why: there are too few trades to tell an edge from luck (116 trades in IS + OOS); random trades at the same hours do about as well (p = 0.1089); most of the in-sample edge did not carry into 2023–2025 (IS 0.48R, OOS 0.119R); the net profit rests on a handful of trades (the best 4.8% of OOS trades hold all the net profit); without its few best winners it loses (OOS avg R without the best 4: -0.053); it lost money in more than one year (losing years (IS + OOS): 2019, 2025). What would have to be true: the setup would have to fire at least 150 times in 2019 → mid-2025; the real trades would have to beat 95% of random ones; the out-of-sample average would have to hold at least half the in-sample one; the profit would have to be spread over more of the trades; the typical trade would have to be profitable, not just the outliers; no more than one year in 2019 → mid-2025 could be a loser.
