import type { Hypothesis } from "../engine";
import { withExit } from "../exits";
import { pooledFilterOn } from "../meta";
import base from "./core-sessions";
import { BASE_PARAMS, POOL } from "./pool";

/** Exit management (scripts/lab/exits.ts) on core-sessions-pml: same entries, be exit. */
const h: Hypothesis = {
  id: "core-sessions-pml-x-be",
  hypothesis: "The core-sessions trades kept by the pooled meta-labeling filter (as core-sessions-pml), managed by moving the stop to the entry once a trade has reached +`at` R, earn more per trade than with the method's own exit.",
  grid: { at: [0.75, 1, 1.5] },
  trades: (ctx, p) => pooledFilterOn(ctx, POOL, "core-sessions", base.trades(withExit(ctx, { ...p, exit: "be" }), BASE_PARAMS["core-sessions"])),
};
export default h;
