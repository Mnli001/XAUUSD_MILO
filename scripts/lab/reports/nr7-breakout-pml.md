# nr7-breakout-pml: KILL

**Hypothesis.** The nr7-breakout trades that one L2 logistic model of all 15 methods' 2019–2022 trades (the same features plus the method as a one-hot) rates likely to win, kept above its in-sample threshold, earn more per trade than all of them.

Data 2019-01-01 → 2026-11-24 (hash 695dfe74d4cb4458), definition 5a1246dcf40a680d, run 2026-12-05T09:15:02.834Z. In-sample 2019-01-01 → 2022-12-31, out-of-sample 2023-01-01 → 2025-06-30, final hold-out 2025-07-01 → end (sealed: opened only for a PASS candidate).

## Parameters
Chosen on in-sample average R: **(deployed, no grid)**.

| params | IS n | IS avg R |
|---|---|---|
| (deployed, no grid) | 63 | 0.2933 |

Neighbours: none (single cell).

## Metrics (R after $0.30 spread + slippage; last column at $0.50 spread: avg / total)
| segment | n | /day | win | avg win | avg loss | payoff | expectancy | PF | total | max DD | losing streak | t | $0.50 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| in-sample | 63 | 0.06 | 49.2% | 1.425 | -0.803 | 1.775 | 0.293 | 1.72 | 18.5 | 5.9 | 4 | 1.7 | 0.269 / 16.9 |
| out-of-sample | 60 | 0.09 | 38.3% | 0.897 | -0.905 | 0.991 | -0.214 | 0.62 | -12.9 | 18.2 | 6 | -1.64 | -0.235 / -14.1 |
| final hold-out | sealed | | | | | | | | | | | | |

Per year (IS + OOS, R): 2019 1.2 · 2020 7.6 · 2021 4.1 · 2022 5.3 · 2023 -9.5 · 2024 -3.4 · 2025 0.4. Long 71 trades -0.072R avg · short 52 trades 0.206R avg.

## Critic
- **FAIL** — costs x2: OOS avg R at $0.80 a trade: -0.255
- **FAIL** — entry one bar later: OOS avg R: -0.158 (53 trades)
- **FAIL** — without the top 5% winners: OOS avg R without the best 3: -0.351
- **FAIL** — random-entry baseline: p = 0.8871 over 1000 replications (same count, same hours, random day and side)
- **FAIL** — per-year: losing years (IS + OOS): 2023, 2024
- **FAIL** — long vs short: long 71 trades -0.072R avg, short 52 trades 0.206R avg
- pass — look-ahead probe: IS + OOS avg R 0.046 → 0.045 with the inputs one more bar old

## Monte Carlo (10,000 runs on the OOS trades)
- Total R after 250 trades: 5% -79.3 · 50% -53.9 · 95% -27.5
- 95th percentile max drawdown: 81.7R (bootstrap, 250 trades) · 19.9R (the real trades reshuffled)
- P(total R < 0 after 100 trades): 98.0%
- Risk of ruin (equity to 70% within 250 trades): 91.81% at 1% risk · 99.46% at 2% risk

## Red flags
- **fewer than 150 trades** (fatal): 123 trades in IS + OOS
- **expectancy <= 0 at $0.50 spread** (criterion): OOS -0.235R
- **p-value > 0.05** (criterion): p = 0.8871
- **OOS expectancy < 50% of in-sample** (minor): IS 0.293R, OOS -0.214R
- **single-year dependence** (minor): IS + OOS 5.6R, best year 7.6R
- **one side carrying everything** (minor): long 71 trades -0.072R avg, short 52 trades 0.206R avg
- **dies at double costs** (minor): OOS avg R at $0.80 a trade: -0.255
- **dies with the entry one bar later** (minor): OOS avg R: -0.158 (53 trades)
- **dies without the top 5% winners** (minor): OOS avg R without the best 3: -0.351
- **more than one losing year** (minor): losing years (IS + OOS): 2023, 2024

## Pass bar
- **missed** — OOS expectancy > 0.05R at $0.50 spread: -0.235R
- **missed** — OOS PF >= 1.2: PF 0.62
- **missed** — p <= 0.05: p = 0.8871
- **missed** — 0-1 minor red flags: 7 minor
- **missed** — Monte Carlo P(loss after 100 trades) < 25%: 98%

## Verdict: KILL

**Autopsy.** KILL: out of sample it lost (-0.214R a trade). Why: there are too few trades to tell an edge from luck (123 trades in IS + OOS); a realistic spread eats the whole edge (OOS -0.235R); random trades at the same hours do about as well (p = 0.8871); most of the in-sample edge did not carry into 2023–2025 (IS 0.293R, OOS -0.214R); one good year carries the whole record (IS + OOS 5.6R, best year 7.6R); only one direction makes money (long 71 trades -0.072R avg, short 52 trades 0.206R avg); doubling the costs makes it lose (OOS avg R at $0.80 a trade: -0.255); fifteen minutes of delay at the entry kill it (OOS avg R: -0.158 (53 trades)); without its few best winners it loses (OOS avg R without the best 3: -0.351); it lost money in more than one year (losing years (IS + OOS): 2023, 2024); it misses "OOS PF >= 1.2" (PF 0.62); it misses "Monte Carlo P(loss after 100 trades) < 25%" (98%). What would have to be true: the setup would have to fire at least 150 times in 2019 → mid-2025; the average trade would have to make more than the extra cost; the real trades would have to beat 95% of random ones; the out-of-sample average would have to hold at least half the in-sample one; the other years together would have to be positive; longs and shorts would both have to pay; the edge per trade would have to be wider than the costs twice over; the edge would have to survive a slightly late fill; the typical trade would have to be profitable, not just the outliers; no more than one year in 2019 → mid-2025 could be a loser; it would have to meet "OOS PF >= 1.2"; it would have to meet "Monte Carlo P(loss after 100 trades) < 25%".
