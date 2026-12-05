import type { Hypothesis } from "../engine";
import { withExit } from "../exits";
import { pooledFilterOn } from "../meta";
import base from "./exp-ny-orb";
import { BASE_PARAMS, POOL } from "./pool";

/** Exit management (scripts/lab/exits.ts) on exp-ny-orb-pml: same entries, trail exit. */
const h: Hypothesis = {
  id: "exp-ny-orb-pml-x-trail",
  hypothesis: "The exp-ny-orb trades kept by the pooled meta-labeling filter (as exp-ny-orb-pml), managed by trailing the stop by `k` 15-minute ATRs from +1R (target kept or dropped), earn more per trade than with the method's own exit.",
  grid: { k: [1, 2, 3], target: ["keep", "none"] },
  trades: (ctx, p) => pooledFilterOn(ctx, POOL, "exp-ny-orb", base.trades(withExit(ctx, { ...p, exit: "trail" }), BASE_PARAMS["exp-ny-orb"])),
};
export default h;
