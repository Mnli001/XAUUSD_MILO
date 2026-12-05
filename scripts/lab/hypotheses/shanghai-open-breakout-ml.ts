import type { Hypothesis } from "../engine";
import { metaFilter } from "../meta";
import base from "./shanghai-open-breakout";
import { BASE_PARAMS } from "./pool";

/** shanghai-open-breakout at its recorded parameters, filtered by its own meta-labeling model (scripts/lab/meta.ts), frozen on 2019–2022. */
const h: Hypothesis = {
  id: "shanghai-open-breakout-ml",
  hypothesis: "The shanghai-open-breakout trades that an L2 logistic model of its own 2019–2022 trades (trend, volatility, range, stop, time, distance to yesterday's and the week's levels, 5-day return, its last 10 closed trades, spread to stop) rates likely to win, kept above the in-sample threshold, earn more per trade than all of them.",
  grid: {}, // λ and the keep share are chosen inside 2019–2022 by the fixed procedure in meta.ts
  trades: (ctx) => metaFilter(ctx, base.id, base.trades(ctx, BASE_PARAMS[base.id])),
};
export default h;
