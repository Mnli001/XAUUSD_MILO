import type { Hypothesis } from "../engine";
import { withExit } from "../exits";
import base from "./core-sessions";
import { BASE_PARAMS } from "./pool";

/** Exit management (scripts/lab/exits.ts) on core-sessions: same entries, time exit. */
const h: Hypothesis = {
  id: "core-sessions-x-time",
  hypothesis: "The core-sessions trades, managed by closing every trade after `hours` hours, earn more per trade than with the method's own exit.",
  grid: { hours: [2, 4, 8] },
  trades: (ctx, p) => base.trades(withExit(ctx, { ...p, exit: "time" }), BASE_PARAMS["core-sessions"]),
};
export default h;
