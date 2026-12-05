import type { Hypothesis } from "../engine";
import { withExit } from "../exits";
import base from "./core-sessions";
import { BASE_PARAMS } from "./pool";

/** Exit management (scripts/lab/exits.ts) on core-sessions: same entries, partial exit. */
const h: Hypothesis = {
  id: "core-sessions-x-partial",
  hypothesis: "The core-sessions trades, managed by closing a `size` share at +1R and running the rest to the target, earn more per trade than with the method's own exit.",
  grid: { size: [0.33, 0.5, 0.67] },
  trades: (ctx, p) => base.trades(withExit(ctx, { ...p, exit: "partial" }), BASE_PARAMS["core-sessions"]),
};
export default h;
