import type { Hypothesis } from "../engine";
import { withExit } from "../exits";
import { pooledFilterOn } from "../meta";
import base from "./exp-ny-orb";
import { BASE_PARAMS, POOL } from "./pool";

/** Exit management (scripts/lab/exits.ts) on exp-ny-orb-pml: same entries, be exit. */
const h: Hypothesis = {
  id: "exp-ny-orb-pml-x-be",
  hypothesis: "The exp-ny-orb trades kept by the pooled meta-labeling filter (as exp-ny-orb-pml), managed by moving the stop to the entry once a trade has reached +`at` R, earn more per trade than with the method's own exit.",
  grid: { at: [0.75, 1, 1.5] },
  trades: (ctx, p) => pooledFilterOn(ctx, POOL, "exp-ny-orb", base.trades(withExit(ctx, { ...p, exit: "be" }), BASE_PARAMS["exp-ny-orb"])),
};
export default h;
