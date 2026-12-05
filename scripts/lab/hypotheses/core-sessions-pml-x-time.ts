import type { Hypothesis } from "../engine";
import { withExit } from "../exits";
import { pooledFilterOn } from "../meta";
import base from "./core-sessions";
import { BASE_PARAMS, POOL } from "./pool";

/** Exit management (scripts/lab/exits.ts) on core-sessions-pml: same entries, time exit. */
const h: Hypothesis = {
  id: "core-sessions-pml-x-time",
  hypothesis: "The core-sessions trades kept by the pooled meta-labeling filter (as core-sessions-pml), managed by closing every trade after `hours` hours, earn more per trade than with the method's own exit.",
  grid: { hours: [2, 4, 8] },
  trades: (ctx, p) => pooledFilterOn(ctx, POOL, "core-sessions", base.trades(withExit(ctx, { ...p, exit: "time" }), BASE_PARAMS["core-sessions"])),
};
export default h;
