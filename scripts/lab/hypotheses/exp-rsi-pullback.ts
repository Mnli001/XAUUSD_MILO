import { expRuleOf } from "../../../src/lib/setup/expRules";
import { expShape, type Hypothesis } from "../engine";

const rule = expRuleOf("exp-rsi-pullback")!;
/** The live experimental method as encoded, filled at the signal close as it trades live. */
const h: Hypothesis = {
  id: "exp-rsi-pullback",
  hypothesis: "In a strong 4-hour trend (|score| >= 35), a 15-minute RSI(14) cross back over 40 (under 60 for shorts) 07:00–18:00 UTC reaches 2R before a 0.2 daily ATR stop.",
  grid: {}, // the deployed settings; not re-tuned here
  trades: (ctx) => ctx.fill(expShape(ctx, rule.signals(ctx.m15, ctx.scores), rule.from, rule.to), "close"),
};
export default h;
