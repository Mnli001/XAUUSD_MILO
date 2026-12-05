import type { Hypothesis } from "../engine";
import { withExit } from "../exits";
import { pooledFilterOn } from "../meta";
import base from "./core-sessions";
import { BASE_PARAMS, POOL } from "./pool";

/** Exit management (scripts/lab/exits.ts) on core-sessions-pml: same entries, partial exit. */
const h: Hypothesis = {
  id: "core-sessions-pml-x-partial",
  hypothesis: "The core-sessions trades kept by the pooled meta-labeling filter (as core-sessions-pml), managed by closing a `size` share at +1R and running the rest to the target, earn more per trade than with the method's own exit.",
  grid: { size: [0.33, 0.5, 0.67] },
  trades: (ctx, p) => pooledFilterOn(ctx, POOL, "core-sessions", base.trades(withExit(ctx, { ...p, exit: "partial" }), BASE_PARAMS["core-sessions"])),
};
export default h;
