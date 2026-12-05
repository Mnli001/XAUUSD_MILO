import type { Hypothesis } from "../engine";
import { withExit } from "../exits";
import { pooledFilterOn } from "../meta";
import base from "./core-sessions";
import { BASE_PARAMS, POOL } from "./pool";

/** Exit management (scripts/lab/exits.ts) on core-sessions-pml: same entries, target exit. */
const h: Hypothesis = {
  id: "core-sessions-pml-x-target",
  hypothesis: "The core-sessions trades kept by the pooled meta-labeling filter (as core-sessions-pml), managed by setting the target to `rr` R, earn more per trade than with the method's own exit.",
  grid: { rr: [2, 3, 4] },
  trades: (ctx, p) => pooledFilterOn(ctx, POOL, "core-sessions", base.trades(withExit(ctx, { ...p, exit: "target" }), BASE_PARAMS["core-sessions"])),
};
export default h;
