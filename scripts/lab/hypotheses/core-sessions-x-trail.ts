import type { Hypothesis } from "../engine";
import { withExit } from "../exits";
import base from "./core-sessions";
import { BASE_PARAMS } from "./pool";

/** Exit management (scripts/lab/exits.ts) on core-sessions: same entries, trail exit. */
const h: Hypothesis = {
  id: "core-sessions-x-trail",
  hypothesis: "The core-sessions trades, managed by trailing the stop by `k` 15-minute ATRs from +1R (target kept or dropped), earn more per trade than with the method's own exit.",
  grid: { k: [1, 2, 3], target: ["keep", "none"] },
  trades: (ctx, p) => base.trades(withExit(ctx, { ...p, exit: "trail" }), BASE_PARAMS["core-sessions"]),
};
export default h;
