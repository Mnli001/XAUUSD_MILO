# monday-gap-fill-pml: KILL

**Hypothesis.** The monday-gap-fill trades that one L2 logistic model of all 15 methods' 2019–2022 trades (the same features plus the method as a one-hot) rates likely to win, kept above its in-sample threshold, earn more per trade than all of them.

Data 2019-01-01 → 2026-11-24 (hash 695dfe74d4cb4458), definition 26beb2af1609b6cc, run 2026-12-05T09:15:02.711Z. In-sample 2019-01-01 → 2022-12-31, out-of-sample 2023-01-01 → 2025-06-30, final hold-out 2025-07-01 → end (sealed: opened only for a PASS candidate).

## Parameters
Chosen on in-sample average R: **(deployed, no grid)**.

| params | IS n | IS avg R |
|---|---|---|
| (deployed, no grid) | 37 | -0.1401 |

Neighbours: none (single cell).

## Metrics (R after $0.30 spread + slippage; last column at $0.50 spread: avg / total)
| segment | n | /day | win | avg win | avg loss | payoff | expectancy | PF | total | max DD | losing streak | t | $0.50 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| in-sample | 37 | 0.04 | 48.6% | 0.813 | -1.043 | 0.779 | -0.14 | 0.74 | -5.2 | 6.3 | 4 | -0.88 | -0.174 / -6.4 |
| out-of-sample | 45 | 0.07 | 62.2% | 0.924 | -1.071 | 0.862 | 0.17 | 1.42 | 7.6 | 3.3 | 3 | 1.16 | 0.137 / 6.2 |
| final hold-out | sealed | | | | | | | | | | | | |

Per year (IS + OOS, R): 2019 -3.1 · 2020 -0.9 · 2021 1.5 · 2022 -2.5 · 2023 1.9 · 2024 0.5 · 2025 5.4. Long 46 trades -0.014R avg · short 36 trades 0.086R avg.

## Critic
- pass — costs x2: OOS avg R at $0.80 a trade: 0.103
- pass — entry one bar later: OOS avg R: 0.229 (43 trades)
- pass — without the top 5% winners: OOS avg R without the best 3: 0.112
- **FAIL** — random-entry baseline: p = 0.0539 over 1000 replications (same count, same hours, random day and side)
- **FAIL** — per-year: losing years (IS + OOS): 2019, 2020, 2022
- **FAIL** — long vs short: long 46 trades -0.014R avg, short 36 trades 0.086R avg
- pass — look-ahead probe: IS + OOS avg R 0.03 → -0.062 with the inputs one more bar old

## Monte Carlo (10,000 runs on the OOS trades)
- Total R after 250 trades: 5% 17.4 · 50% 42.2 · 95% 68.1
- 95th percentile max drawdown: 15R (bootstrap, 250 trades) · 7.2R (the real trades reshuffled)
- P(total R < 0 after 100 trades): 4.2%
- Risk of ruin (equity to 70% within 250 trades): 0.00% at 1% risk · 0.16% at 2% risk

## Red flags
- **fewer than 150 trades** (fatal): 82 trades in IS + OOS
- **p-value > 0.05** (criterion): p = 0.0539
- **OOS expectancy < 50% of in-sample** (minor): IS -0.14R, OOS 0.17R
- **single-year dependence** (minor): IS + OOS 2.5R, best year 5.4R
- **one side carrying everything** (minor): long 46 trades -0.014R avg, short 36 trades 0.086R avg
- **more than one losing year** (minor): losing years (IS + OOS): 2019, 2020, 2022

## Pass bar
- met — OOS expectancy > 0.05R at $0.50 spread: 0.137R
- met — OOS PF >= 1.2: PF 1.42
- **missed** — p <= 0.05: p = 0.0539
- **missed** — 0-1 minor red flags: 4 minor
- met — Monte Carlo P(loss after 100 trades) < 25%: 4.2%

## Verdict: KILL

**Autopsy.** KILL: out of sample it made 0.17R a trade, not enough to trust. Why: there are too few trades to tell an edge from luck (82 trades in IS + OOS); random trades at the same hours do about as well (p = 0.0539); most of the in-sample edge did not carry into 2023–2025 (IS -0.14R, OOS 0.17R); one good year carries the whole record (IS + OOS 2.5R, best year 5.4R); only one direction makes money (long 46 trades -0.014R avg, short 36 trades 0.086R avg); it lost money in more than one year (losing years (IS + OOS): 2019, 2020, 2022). What would have to be true: the setup would have to fire at least 150 times in 2019 → mid-2025; the real trades would have to beat 95% of random ones; the out-of-sample average would have to hold at least half the in-sample one; the other years together would have to be positive; longs and shorts would both have to pay; no more than one year in 2019 → mid-2025 could be a loser.
