import type { Hypothesis } from "../engine";
import { pooledFilter } from "../meta";
import { POOL } from "./pool";

/** core-sessions at its recorded parameters, filtered by the pooled meta-labeling model of all 15 methods (scripts/lab/meta.ts), frozen on 2019–2022. */
const h: Hypothesis = {
  id: "core-sessions-pml",
  hypothesis: "The core-sessions trades that one L2 logistic model of all 15 methods' 2019–2022 trades (the same features plus the method as a one-hot) rates likely to win, kept above its in-sample threshold, earn more per trade than all of them.",
  grid: {}, // λ and the keep share are chosen inside 2019–2022 by the fixed procedure in meta.ts
  trades: (ctx) => pooledFilter(ctx, POOL, "core-sessions"),
};
export default h;
