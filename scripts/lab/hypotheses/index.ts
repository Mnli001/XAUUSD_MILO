import type { Hypothesis } from "../engine";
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
import noDaily from "./core-no-daily";
import noH4 from "./core-no-h4";
import knM15 from "./kn-ema-m15";
import knH1 from "./kn-ema-h1";
import knH4 from "./kn-ema-h4";
import knD1 from "./kn-ema-d1";

import ml0 from "./core-sessions-ml";
import pml0 from "./core-sessions-pml";
import ml1 from "./exp-ny-orb-ml";
import pml1 from "./exp-ny-orb-pml";
import ml2 from "./exp-smc-ob-ml";
import pml2 from "./exp-smc-ob-pml";
import ml3 from "./exp-rsi-pullback-ml";
import pml3 from "./exp-rsi-pullback-pml";
import ml4 from "./london-orb-ml";
import pml4 from "./london-orb-pml";
import ml5 from "./asian-fade-london-ml";
import pml5 from "./asian-fade-london-pml";
import ml6 from "./ny-1500-fade-ml";
import pml6 from "./ny-1500-fade-pml";
import ml7 from "./pdhl-breakout-h4-ml";
import pml7 from "./pdhl-breakout-h4-pml";
import ml8 from "./inside-day-breakout-ml";
import pml8 from "./inside-day-breakout-pml";
import ml9 from "./monday-gap-fill-ml";
import pml9 from "./monday-gap-fill-pml";
import ml10 from "./nr7-breakout-ml";
import pml10 from "./nr7-breakout-pml";
import ml11 from "./pweek-sweep-ml";
import pml11 from "./pweek-sweep-pml";
import ml12 from "./overlap-ema-pullback-ml";
import pml12 from "./overlap-ema-pullback-pml";
import ml13 from "./late-trend-drift-ml";
import pml13 from "./late-trend-drift-pml";
import ml14 from "./shanghai-open-breakout-ml";
import pml14 from "./shanghai-open-breakout-pml";

import x0 from "./core-sessions-x-be";
import x1 from "./core-sessions-x-partial";
import x2 from "./core-sessions-x-trail";
import x3 from "./core-sessions-x-time";
import x4 from "./core-sessions-x-target";
import x5 from "./core-sessions-pml-x-be";
import x6 from "./core-sessions-pml-x-partial";
import x7 from "./core-sessions-pml-x-trail";
import x8 from "./core-sessions-pml-x-time";
import x9 from "./core-sessions-pml-x-target";
import x10 from "./exp-ny-orb-pml-x-be";
import x11 from "./exp-ny-orb-pml-x-partial";
import x12 from "./exp-ny-orb-pml-x-trail";
import x13 from "./exp-ny-orb-pml-x-time";
import x14 from "./exp-ny-orb-pml-x-target";

/** Every hypothesis the lab knows; each lives in hypotheses/<id>.ts (the file is its definition and is hashed). */
export const HYPOTHESES: Hypothesis[] = [core, orb, smc, rsi, londonOrb, asianFade, ny1500, pdhl, insideDay, mondayGap, nr7, pweek, overlapEma, lateTrend, shanghai,
  // meta-labeling filters (scripts/lab/meta.ts): each method's own model (-ml) and the pooled model (-pml)
  ml0, ml1, ml2, ml3, ml4, ml5, ml6, ml7, ml8, ml9, ml10, ml11, ml12, ml13, ml14, pml0, pml1, pml2, pml3, pml4, pml5, pml6, pml7, pml8, pml9, pml10, pml11, pml12, pml13, pml14,
  // exit management (scripts/lab/exits.ts) on the methods that were PASS or WATCH after the filters, and on the core
  x0, x1, x2, x3, x4, x5, x6, x7, x8, x9, x10, x11, x12, x13, x14,
  // trend-filter ablations on the core
  noDaily, noH4,
  // the KN Smart TP SL indicator (EMA 5/13 cross, 1.5 ATR stop)
  knM15, knH1, knH4, knD1];
