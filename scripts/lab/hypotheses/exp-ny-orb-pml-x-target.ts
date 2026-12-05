import type { Hypothesis } from "../engine";
import { withExit } from "../exits";
import { pooledFilterOn } from "../meta";
import base from "./exp-ny-orb";
import { BASE_PARAMS, POOL } from "./pool";

/** Exit management (scripts/lab/exits.ts) on exp-ny-orb-pml: same entries, target exit. */
const h: Hypothesis = {
  id: "exp-ny-orb-pml-x-target",
  hypothesis: "The exp-ny-orb trades kept by the pooled meta-labeling filter (as exp-ny-orb-pml), managed by setting the target to `rr` R, earn more per trade than with the method's own exit.",
  grid: { rr: [2, 3, 4] },
  trades: (ctx, p) => pooledFilterOn(ctx, POOL, "exp-ny-orb", base.trades(withExit(ctx, { ...p, exit: "target" }), BASE_PARAMS["exp-ny-orb"])),
};
export default h;
