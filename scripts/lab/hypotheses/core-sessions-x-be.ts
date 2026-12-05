import type { Hypothesis } from "../engine";
import { withExit } from "../exits";
import base from "./core-sessions";
import { BASE_PARAMS } from "./pool";

/** Exit management (scripts/lab/exits.ts) on core-sessions: same entries, be exit. */
const h: Hypothesis = {
  id: "core-sessions-x-be",
  hypothesis: "The core-sessions trades, managed by moving the stop to the entry once a trade has reached +`at` R, earn more per trade than with the method's own exit.",
  grid: { at: [0.75, 1, 1.5] },
  trades: (ctx, p) => base.trades(withExit(ctx, { ...p, exit: "be" }), BASE_PARAMS["core-sessions"]),
};
export default h;
