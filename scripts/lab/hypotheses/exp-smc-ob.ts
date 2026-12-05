import { expRuleOf } from "../../../src/lib/setup/expRules";
import { expShape, type Hypothesis } from "../engine";

const rule = expRuleOf("exp-smc-ob")!;
/** The live experimental method as encoded, filled at the signal close as it trades live. */
const h: Hypothesis = {
  id: "exp-smc-ob",
  hypothesis: "After a swing sweep, a reclaim and a break of structure, the first close back out of the order block / FVG in the 4-hour trend's direction (07:00–18:00 UTC) reaches 3R before a stop beyond the sweep.",
  grid: {}, // the deployed settings; not re-tuned here
  trades: (ctx) => ctx.fill(expShape(ctx, rule.signals(ctx.m15, ctx.scores), rule.from, rule.to), "close"),
};
export default h;
