# shanghai-open-breakout-pml: KILL

**Hypothesis.** The shanghai-open-breakout trades that one L2 logistic model of all 15 methods' 2019–2022 trades (the same features plus the method as a one-hot) rates likely to win, kept above its in-sample threshold, earn more per trade than all of them.

Data 2019-01-01 → 2026-11-24 (hash 695dfe74d4cb4458), definition 7451ae3ec0cff4bb, run 2026-12-05T09:15:03.316Z. In-sample 2019-01-01 → 2022-12-31, out-of-sample 2023-01-01 → 2025-06-30, final hold-out 2025-07-01 → end (sealed: opened only for a PASS candidate).

## Parameters
Chosen on in-sample average R: **(deployed, no grid)**.

| params | IS n | IS avg R |
|---|---|---|
| (deployed, no grid) | 0 | 0 |

Neighbours: none (single cell).

## Metrics (R after $0.30 spread + slippage; last column at $0.50 spread: avg / total)
| segment | n | /day | win | avg win | avg loss | payoff | expectancy | PF | total | max DD | losing streak | t | $0.50 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| in-sample | 0 | 0 | 0% | 0 | 0 | — | 0 | — | 0 | 0 | 0 | 0 | 0 / 0 |
| out-of-sample | 0 | 0 | 0% | 0 | 0 | — | 0 | — | 0 | 0 | 0 | 0 | 0 / 0 |
| final hold-out | sealed | | | | | | | | | | | | |

Per year (IS + OOS, R): . Long 0 trades 0R avg · short 0 trades 0R avg.

## Critic
- **FAIL** — costs x2: OOS avg R at $0.80 a trade: 0
- **FAIL** — entry one bar later: OOS avg R: 0 (0 trades)
- **FAIL** — without the top 5% winners: OOS avg R without the best 0: 0
- **FAIL** — random-entry baseline: p = 1 over 1000 replications (same count, same hours, random day and side)
- pass — per-year: losing years (IS + OOS): none
- pass — long vs short: long 0 trades 0R avg, short 0 trades 0R avg
- pass — look-ahead probe: IS + OOS avg R 0 → -0.454 with the inputs one more bar old

## Monte Carlo (10,000 runs on the OOS trades)
- Total R after 250 trades: 5% 0 · 50% 0 · 95% 0
- 95th percentile max drawdown: 0R (bootstrap, 250 trades) · 0R (the real trades reshuffled)
- P(total R < 0 after 100 trades): 100.0%
- Risk of ruin (equity to 70% within 250 trades): 100.00% at 1% risk · 100.00% at 2% risk

## Red flags
- **fewer than 150 trades** (fatal): 0 trades in IS + OOS
- **expectancy <= 0 at $0.50 spread** (criterion): OOS 0R
- **p-value > 0.05** (criterion): p = 1
- **OOS expectancy < 50% of in-sample** (minor): IS 0R, OOS 0R
- **dies at double costs** (minor): OOS avg R at $0.80 a trade: 0
- **dies with the entry one bar later** (minor): OOS avg R: 0 (0 trades)
- **dies without the top 5% winners** (minor): OOS avg R without the best 0: 0

## Pass bar
- **missed** — OOS expectancy > 0.05R at $0.50 spread: 0R
- **missed** — OOS PF >= 1.2: PF null
- **missed** — p <= 0.05: p = 1
- **missed** — 0-1 minor red flags: 4 minor
- **missed** — Monte Carlo P(loss after 100 trades) < 25%: 100%

## Verdict: KILL

**Autopsy.** KILL: out of sample it lost (0R a trade). Why: there are too few trades to tell an edge from luck (0 trades in IS + OOS); a realistic spread eats the whole edge (OOS 0R); random trades at the same hours do about as well (p = 1); most of the in-sample edge did not carry into 2023–2025 (IS 0R, OOS 0R); doubling the costs makes it lose (OOS avg R at $0.80 a trade: 0); fifteen minutes of delay at the entry kill it (OOS avg R: 0 (0 trades)); without its few best winners it loses (OOS avg R without the best 0: 0); it misses "OOS PF >= 1.2" (PF null); it misses "Monte Carlo P(loss after 100 trades) < 25%" (100%). What would have to be true: the setup would have to fire at least 150 times in 2019 → mid-2025; the average trade would have to make more than the extra cost; the real trades would have to beat 95% of random ones; the out-of-sample average would have to hold at least half the in-sample one; the edge per trade would have to be wider than the costs twice over; the edge would have to survive a slightly late fill; the typical trade would have to be profitable, not just the outliers; it would have to meet "OOS PF >= 1.2"; it would have to meet "Monte Carlo P(loss after 100 trades) < 25%".
