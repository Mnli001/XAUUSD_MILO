import type { Methods } from "../meta";
import core from "./core-sessions";
import orb from "./exp-ny-orb";
import smc from "./exp-smc-ob";
import rsi from "./exp-rsi-pullback";
import londonOrb from "./london-orb";
import asianFade from "./asian-fade-london";
import ny1500 from "./ny-1500-fade";
import pdhl from "./pdhl-breakout-h4";
import insideDay from "./inside-day-breakout";
import mondayGap from "./monday-gap-fill";
import nr7 from "./nr7-breakout";
import pweek from "./pweek-sweep";
import overlapEma from "./overlap-ema-pullback";
import lateTrend from "./late-trend-drift";
import shanghai from "./shanghai-open-breakout";

/** Not a hypothesis: the 15 methods at the parameters the ledger recorded for them, for the meta-labeling filters (-ml, -pml). */
export const BASE_PARAMS: Record<string, Record<string, number | string>> = {
  "core-sessions": {}, "exp-ny-orb": {}, "exp-smc-ob": {}, "exp-rsi-pullback": {},
  "london-orb": { rr: 3, stop: "edge", trend: "both" }, "asian-fade-london": { rr: 2, weak: "weak", poke: 0.05 },
  "ny-1500-fade": { k: 0.3, rr: 2 }, "pdhl-breakout-h4": { k: 0.35, rr: 3 }, "inside-day-breakout": { rr: 2, trend: "daily" },
  "monday-gap-fill": { g: 0.1, s: 1 }, "nr7-breakout": { rr: 3, trend: "none" }, "pweek-sweep": { rr: 2, poke: 0 },
  "overlap-ema-pullback": { thr: 65, rr: 1.5 }, "late-trend-drift": { thr: 65, s: 0.25, rr: 1 }, "shanghai-open-breakout": { rr: 3, stop: "edge" },
};
export const BASES = [core, orb, smc, rsi, londonOrb, asianFade, ny1500, pdhl, insideDay, mondayGap, nr7, pweek, overlapEma, lateTrend, shanghai];
export const POOL: Methods = BASES.map((h) => ({ id: h.id, trades: (ctx) => h.trades(ctx, BASE_PARAMS[h.id]) }));
