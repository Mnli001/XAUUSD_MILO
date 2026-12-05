import type { Hypothesis } from "../engine";
import { withExit } from "../exits";
import { pooledFilterOn } from "../meta";
import base from "./exp-ny-orb";
import { BASE_PARAMS, POOL } from "./pool";

/** Exit management (scripts/lab/exits.ts) on exp-ny-orb-pml: same entries, partial exit. */
const h: Hypothesis = {
  id: "exp-ny-orb-pml-x-partial",
  hypothesis: "The exp-ny-orb trades kept by the pooled meta-labeling filter (as exp-ny-orb-pml), managed by closing a `size` share at +1R and running the rest to the target, earn more per trade than with the method's own exit.",
  grid: { size: [0.33, 0.5, 0.67] },
  trades: (ctx, p) => pooledFilterOn(ctx, POOL, "exp-ny-orb", base.trades(withExit(ctx, { ...p, exit: "partial" }), BASE_PARAMS["exp-ny-orb"])),
};
export default h;
