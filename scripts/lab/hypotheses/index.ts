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

/** Every hypothesis the lab knows; each lives in hypotheses/<id>.ts (the file is its definition and is hashed). */
export const HYPOTHESES: Hypothesis[] = [core, orb, smc, rsi, londonOrb, asianFade, ny1500, pdhl, insideDay, mondayGap, nr7, pweek, overlapEma, lateTrend, shanghai];
