import { expRuleOf } from "../../../src/lib/setup/expRules";
import { expShape, type Hypothesis } from "../engine";

const rule = expRuleOf("exp-ny-orb")!;
/** The live experimental method as encoded, filled at the signal close as it trades live. */
const h: Hypothesis = {
  id: "exp-ny-orb",
  hypothesis: "The first 15-minute close beyond the 13:30–14:00 UTC New York opening range, 14:00–17:00 UTC in the 4-hour trend's direction, reaches 1.5R before the far edge of the range.",
  grid: {}, // the deployed settings; not re-tuned here
  trades: (ctx) => ctx.fill(expShape(ctx, rule.signals(ctx.m15, ctx.scores), rule.from, rule.to), "close"),
};
export default h;
