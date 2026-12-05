# core-sessions-pml: PASS

**Hypothesis.** The core-sessions trades that one L2 logistic model of all 15 methods' 2019–2022 trades (the same features plus the method as a one-hot) rates likely to win, kept above its in-sample threshold, earn more per trade than all of them.

Data 2019-01-01 → 2026-11-24 (hash 695dfe74d4cb4458), definition c9b8a85e409c9b92, run 2026-12-05T09:15:01.025Z. In-sample 2019-01-01 → 2022-12-31, out-of-sample 2023-01-01 → 2025-06-30, final hold-out 2025-07-01 → end (opened once, this run).

## Parameters
Chosen on in-sample average R: **(deployed, no grid)**.

| params | IS n | IS avg R |
|---|---|---|
| (deployed, no grid) | 167 | 0.2141 |

Neighbours: none (single cell).

## Metrics (R after $0.30 spread + slippage; last column at $0.50 spread: avg / total)
| segment | n | /day | win | avg win | avg loss | payoff | expectancy | PF | total | max DD | losing streak | t | $0.50 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| in-sample | 167 | 0.16 | 52.7% | 1.104 | -0.777 | 1.42 | 0.214 | 1.58 | 35.7 | 7.1 | 5 | 2.47 | 0.189 / 31.6 |
| out-of-sample | 177 | 0.27 | 52.5% | 1.138 | -0.812 | 1.401 | 0.213 | 1.55 | 37.6 | 10.3 | 6 | 2.38 | 0.191 / 33.8 |
| final hold-out | 59 | 0.16 | 54.2% | 1.301 | -0.797 | 1.632 | 0.341 | 1.93 | 20.1 | 7.5 | 5 | 2.13 | 0.33 / 19.5 |

Per year (IS + OOS, R): 2019 -0.3 · 2020 12.5 · 2021 7.7 · 2022 15.8 · 2023 4.1 · 2024 19.1 · 2025 14.9. Long 244 trades 0.266R avg · short 100 trades 0.085R avg.

## Critic
- pass — costs x2: OOS avg R at $0.80 a trade: 0.17
- pass — entry one bar later: OOS avg R: 0.204 (177 trades)
- pass — without the top 5% winners: OOS avg R without the best 9: 0.084
- pass — random-entry baseline: p = 0.002 over 1000 replications (same count, same hours, random day and side)
- pass — per-year: losing years (IS + OOS): 2019
- pass — long vs short: long 244 trades 0.266R avg, short 100 trades 0.085R avg
- pass — look-ahead probe: IS + OOS avg R 0.213 → 0.15 with the inputs one more bar old

## Monte Carlo (10,000 runs on the OOS trades)
- Total R after 250 trades: 5% 22.8 · 50% 52.9 · 95% 83.9
- 95th percentile max drawdown: 15.9R (bootstrap, 250 trades) · 12.9R (the real trades reshuffled)
- P(total R < 0 after 100 trades): 3.4%
- Risk of ruin (equity to 70% within 250 trades): 0.00% at 1% risk · 0.28% at 2% risk

## Red flags
- **profit from fewer than 10% of trades** (minor): the best 9.6% of OOS trades hold all the net profit

## Pass bar
- met — OOS expectancy > 0.05R at $0.50 spread: 0.191R
- met — OOS PF >= 1.2: PF 1.55
- met — p <= 0.05: p = 0.002
- met — 0-1 minor red flags: 1 minor
- met — Monte Carlo P(loss after 100 trades) < 25%: 3.4%
- met — final hold-out positive: 59 trades, 0.341R avg

## Verdict: PASS
