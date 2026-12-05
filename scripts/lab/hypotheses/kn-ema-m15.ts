import { type Hypothesis } from "../engine";
import { KN_GRID, knSignals } from "./kn-ema-cross";

const h: Hypothesis = {
  id: "kn-ema-m15",
  hypothesis: "On the m15 chart, EMA 5 crossing EMA 13 (the KN Smart TP SL indicator) with a 1.5 x ATR(14) stop reaches its R target before the stop more often than costs allow.",
  grid: KN_GRID,
  trades: (ctx, p) => ctx.fill(knSignals(ctx, p, "m15"), "close"),
};
export default h;