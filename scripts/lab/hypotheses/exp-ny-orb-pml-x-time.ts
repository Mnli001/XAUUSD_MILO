import type { Hypothesis } from "../engine";
import { withExit } from "../exits";
import { pooledFilterOn } from "../meta";
import base from "./exp-ny-orb";
import { BASE_PARAMS, POOL } from "./pool";

/** Exit management (scripts/lab/exits.ts) on exp-ny-orb-pml: same entries, time exit. */
const h: Hypothesis = {
  id: "exp-ny-orb-pml-x-time",
  hypothesis: "The exp-ny-orb trades kept by the pooled meta-labeling filter (as exp-ny-orb-pml), managed by closing every trade after `hours` hours, earn more per trade than with the method's own exit.",
  grid: { hours: [2, 4, 8] },
  trades: (ctx, p) => pooledFilterOn(ctx, POOL, "exp-ny-orb", base.trades(withExit(ctx, { ...p, exit: "time" }), BASE_PARAMS["exp-ny-orb"])),
};
export default h;
