import { sessionOrders } from "../../../src/lib/bot/ideas";
import { DEFAULT_PARAMS } from "../../../src/lib/bot/strategy";
import { SESSION_RULES } from "../../../src/lib/setup/sessionRules";
import { type Hypothesis, M15, type Sig } from "../engine";

/** The core with the daily filter removed (owner: "it misses entries because it looks at the daily chart"); otherwise as deployed (src/lib/setup/sessionRules.ts), entered at the next bar's open as the site's replay does. */
const h: Hypothesis = {
  id: "core-no-daily",
  hypothesis: "Without the daily trend filter (4-hour trend only, no minimum daily strength): the first 15-minute close out of the Asian (00–07 UTC), New York opening (12:30–13:30) or second-hour (13:30–14:30) range, in the direction the daily and 4-hour trends agree on, reaches 2–3R before the stop at the range middle.",
  grid: {}, // the deployed settings, chosen on 2019–2022 (scripts/session-portfolio-research.ts); not re-tuned here
  trades: (ctx) => SESSION_RULES.map((r) => ({ ...r, minDailyScore: 0 })).flatMap((rule) => {
    const orders = sessionOrders(ctx.m15, rule, { news: [], params: { ...DEFAULT_PARAMS, maxTradesPerDay: 1 }, trend: ctx.h4, confirm: ctx.h4, atr: ctx.atrD, onNews: "skip" });
    const sigs = orders.flatMap((o, i): Sig[] => (o ? [{ i, side: o.side === "BUY" ? 1 : -1, dist: o.stopDist, rr: o.targetDist / o.stopDist, exitAt: ctx.m15[i].time.getTime() + M15 * (1 + (o.maxBars ?? 0)) }] : []));
    return ctx.fill(sigs, "open");
  }).sort((a, b) => a.at - b.at),
};
export default h;
