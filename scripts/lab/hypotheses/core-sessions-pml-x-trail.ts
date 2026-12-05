import type { Hypothesis } from "../engine";
import { withExit } from "../exits";
import { pooledFilterOn } from "../meta";
import base from "./core-sessions";
import { BASE_PARAMS, POOL } from "./pool";

/** Exit management (scripts/lab/exits.ts) on core-sessions-pml: same entries, trail exit. */
const h: Hypothesis = {
  id: "core-sessions-pml-x-trail",
  hypothesis: "The core-sessions trades kept by the pooled meta-labeling filter (as core-sessions-pml), managed by trailing the stop by `k` 15-minute ATRs from +1R (target kept or dropped), earn more per trade than with the method's own exit.",
  grid: { k: [1, 2, 3], target: ["keep", "none"] },
  trades: (ctx, p) => pooledFilterOn(ctx, POOL, "core-sessions", base.trades(withExit(ctx, { ...p, exit: "trail" }), BASE_PARAMS["core-sessions"])),
};
export default h;
