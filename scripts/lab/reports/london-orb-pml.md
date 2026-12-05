# london-orb-pml: KILL

**Hypothesis.** The london-orb trades that one L2 logistic model of all 15 methods' 2019–2022 trades (the same features plus the method as a one-hot) rates likely to win, kept above its in-sample threshold, earn more per trade than all of them.

Data 2019-01-01 → 2026-11-24 (hash 695dfe74d4cb4458), definition 17ee4819ed2b9750, run 2026-12-05T09:15:02.056Z. In-sample 2019-01-01 → 2022-12-31, out-of-sample 2023-01-01 → 2025-06-30, final hold-out 2025-07-01 → end (sealed: opened only for a PASS candidate).

## Parameters
Chosen on in-sample average R: **(deployed, no grid)**.

| params | IS n | IS avg R |
|---|---|---|
| (deployed, no grid) | 30 | 0.4153 |

Neighbours: none (single cell).

## Metrics (R after $0.30 spread + slippage; last column at $0.50 spread: avg / total)
| segment | n | /day | win | avg win | avg loss | payoff | expectancy | PF | total | max DD | losing streak | t | $0.50 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| in-sample | 30 | 0.03 | 56.7% | 1.485 | -0.983 | 1.51 | 0.415 | 1.97 | 12.5 | 2.2 | 2 | 1.57 | 0.386 / 11.6 |
| out-of-sample | 47 | 0.07 | 40.4% | 1.7 | -1.019 | 1.668 | 0.08 | 1.13 | 3.8 | 6.9 | 6 | 0.36 | 0.054 / 2.6 |
| final hold-out | sealed | | | | | | | | | | | | |

Per year (IS + OOS, R): 2019 1.1 · 2020 4.1 · 2021 0.9 · 2022 6.3 · 2023 0.2 · 2024 -0.4 · 2025 4.1. Long 50 trades 0.249R avg · short 27 trades 0.14R avg.

## Critic
- pass — costs x2: OOS avg R at $0.80 a trade: 0.029
- pass — entry one bar later: OOS avg R: 0.041 (34 trades)
- **FAIL** — without the top 5% winners: OOS avg R without the best 3: -0.117
- **FAIL** — random-entry baseline: p = 0.2458 over 1000 replications (same count, same hours, random day and side)
- pass — per-year: losing years (IS + OOS): 2024
- pass — long vs short: long 50 trades 0.249R avg, short 27 trades 0.14R avg
- **FAIL** — look-ahead probe: IS + OOS avg R 0.211 → -0.008 with the inputs one more bar old

## Monte Carlo (10,000 runs on the OOS trades)
- Total R after 250 trades: 5% -18.5 · 50% 20.1 · 95% 59.5
- 95th percentile max drawdown: 37.2R (bootstrap, 250 trades) · 13.6R (the real trades reshuffled)
- P(total R < 0 after 100 trades): 30.8%
- Risk of ruin (equity to 70% within 250 trades): 2.89% at 1% risk · 24.66% at 2% risk

## Red flags
- **fewer than 150 trades** (fatal): 77 trades in IS + OOS
- **look-ahead suspicion** (fatal): IS + OOS avg R 0.211 → -0.008 with the inputs one more bar old
- **p-value > 0.05** (criterion): p = 0.2458
- **OOS expectancy < 50% of in-sample** (minor): IS 0.415R, OOS 0.08R
- **profit from fewer than 10% of trades** (minor): the best 4.3% of OOS trades hold all the net profit
- **dies without the top 5% winners** (minor): OOS avg R without the best 3: -0.117

## Pass bar
- met — OOS expectancy > 0.05R at $0.50 spread: 0.054R
- **missed** — OOS PF >= 1.2: PF 1.13
- **missed** — p <= 0.05: p = 0.2458
- **missed** — 0-1 minor red flags: 3 minor
- **missed** — Monte Carlo P(loss after 100 trades) < 25%: 30.8%

## Verdict: KILL

**Autopsy.** KILL: out of sample it made 0.08R a trade, not enough to trust. Why: there are too few trades to tell an edge from luck (77 trades in IS + OOS); its results collapse when the higher-timeframe inputs are one bar older, a sign it reads the future (IS + OOS avg R 0.211 → -0.008 with the inputs one more bar old); random trades at the same hours do about as well (p = 0.2458); most of the in-sample edge did not carry into 2023–2025 (IS 0.415R, OOS 0.08R); the net profit rests on a handful of trades (the best 4.3% of OOS trades hold all the net profit); without its few best winners it loses (OOS avg R without the best 3: -0.117); it misses "OOS PF >= 1.2" (PF 1.13); it misses "Monte Carlo P(loss after 100 trades) < 25%" (30.8%). What would have to be true: the setup would have to fire at least 150 times in 2019 → mid-2025; the edge would have to survive one more bar of delay on the trend inputs; the real trades would have to beat 95% of random ones; the out-of-sample average would have to hold at least half the in-sample one; the profit would have to be spread over more of the trades; the typical trade would have to be profitable, not just the outliers; it would have to meet "OOS PF >= 1.2"; it would have to meet "Monte Carlo P(loss after 100 trades) < 25%".
