# pdhl-breakout-h4-pml: KILL

**Hypothesis.** The pdhl-breakout-h4 trades that one L2 logistic model of all 15 methods' 2019–2022 trades (the same features plus the method as a one-hot) rates likely to win, kept above its in-sample threshold, earn more per trade than all of them.

Data 2019-01-01 → 2026-11-24 (hash 695dfe74d4cb4458), definition ad3f19abe3112eed, run 2026-12-05T09:15:02.489Z. In-sample 2019-01-01 → 2022-12-31, out-of-sample 2023-01-01 → 2025-06-30, final hold-out 2025-07-01 → end (sealed: opened only for a PASS candidate).

## Parameters
Chosen on in-sample average R: **(deployed, no grid)**.

| params | IS n | IS avg R |
|---|---|---|
| (deployed, no grid) | 155 | 0.1321 |

Neighbours: none (single cell).

## Metrics (R after $0.30 spread + slippage; last column at $0.50 spread: avg / total)
| segment | n | /day | win | avg win | avg loss | payoff | expectancy | PF | total | max DD | losing streak | t | $0.50 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| in-sample | 155 | 0.15 | 47.1% | 1.135 | -0.761 | 1.492 | 0.132 | 1.33 | 20.5 | 7.9 | 6 | 1.39 | 0.106 / 16.4 |
| out-of-sample | 175 | 0.27 | 41.7% | 1.032 | -0.808 | 1.277 | -0.041 | 0.91 | -7.1 | 16.2 | 10 | -0.49 | -0.063 / -11 |
| final hold-out | sealed | | | | | | | | | | | | |

Per year (IS + OOS, R): 2019 6.7 · 2020 7.9 · 2021 3.4 · 2022 1.5 · 2023 2.8 · 2024 -9.4 · 2025 0.3. Long 199 trades 0.053R avg · short 131 trades 0.021R avg.

## Critic
- **FAIL** — costs x2: OOS avg R at $0.80 a trade: -0.086
- **FAIL** — entry one bar later: OOS avg R: -0.004 (154 trades)
- **FAIL** — without the top 5% winners: OOS avg R without the best 9: -0.199
- **FAIL** — random-entry baseline: p = 0.5644 over 1000 replications (same count, same hours, random day and side)
- pass — per-year: losing years (IS + OOS): 2024
- pass — long vs short: long 199 trades 0.053R avg, short 131 trades 0.021R avg
- pass — look-ahead probe: IS + OOS avg R 0.041 → 0.05 with the inputs one more bar old

## Monte Carlo (10,000 runs on the OOS trades)
- Total R after 250 trades: 5% -38.3 · 50% -10.3 · 95% 19
- 95th percentile max drawdown: 45.2R (bootstrap, 250 trades) · 26.4R (the real trades reshuffled)
- P(total R < 0 after 100 trades): 65.0%
- Risk of ruin (equity to 70% within 250 trades): 11.97% at 1% risk · 55.32% at 2% risk

## Red flags
- **expectancy <= 0 at $0.50 spread** (criterion): OOS -0.063R
- **p-value > 0.05** (criterion): p = 0.5644
- **OOS expectancy < 50% of in-sample** (minor): IS 0.132R, OOS -0.041R
- **dies at double costs** (minor): OOS avg R at $0.80 a trade: -0.086
- **dies with the entry one bar later** (minor): OOS avg R: -0.004 (154 trades)
- **dies without the top 5% winners** (minor): OOS avg R without the best 9: -0.199

## Pass bar
- **missed** — OOS expectancy > 0.05R at $0.50 spread: -0.063R
- **missed** — OOS PF >= 1.2: PF 0.91
- **missed** — p <= 0.05: p = 0.5644
- **missed** — 0-1 minor red flags: 4 minor
- **missed** — Monte Carlo P(loss after 100 trades) < 25%: 65%

## Verdict: KILL

**Autopsy.** KILL: out of sample it lost (-0.041R a trade). Why: a realistic spread eats the whole edge (OOS -0.063R); random trades at the same hours do about as well (p = 0.5644); most of the in-sample edge did not carry into 2023–2025 (IS 0.132R, OOS -0.041R); doubling the costs makes it lose (OOS avg R at $0.80 a trade: -0.086); fifteen minutes of delay at the entry kill it (OOS avg R: -0.004 (154 trades)); without its few best winners it loses (OOS avg R without the best 9: -0.199); it misses "OOS PF >= 1.2" (PF 0.91); it misses "Monte Carlo P(loss after 100 trades) < 25%" (65%). What would have to be true: the average trade would have to make more than the extra cost; the real trades would have to beat 95% of random ones; the out-of-sample average would have to hold at least half the in-sample one; the edge per trade would have to be wider than the costs twice over; the edge would have to survive a slightly late fill; the typical trade would have to be profitable, not just the outliers; it would have to meet "OOS PF >= 1.2"; it would have to meet "Monte Carlo P(loss after 100 trades) < 25%".
