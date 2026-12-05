import type { Hypothesis } from "../engine";
import { pooledFilter } from "../meta";
import { POOL } from "./pool";

/** nr7-breakout at its recorded parameters, filtered by the pooled meta-labeling model of all 15 methods (scripts/lab/meta.ts), frozen on 2019–2022. */
const h: Hypothesis = {
  id: "nr7-breakout-pml",
  hypothesis: "The nr7-breakout trades that one L2 logistic model of all 15 methods' 2019–2022 trades (the same features plus the method as a one-hot) rates likely to win, kept above its in-sample threshold, earn more per trade than all of them.",
  grid: {}, // λ and the keep share are chosen inside 2019–2022 by the fixed procedure in meta.ts
  trades: (ctx) => pooledFilter(ctx, POOL, "nr7-breakout"),
};
export default h;
