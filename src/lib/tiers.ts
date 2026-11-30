/**
 * The plan tiers. Each tier opens everything the tiers below it open:
 *   Signal: Telegram signals, Setup, Today, briefs, news calendar, price alerts, course chapters 8–9, the demo web bot.
 *   Robot:  + the MT5 robot, its health notices, the robot's journal and performance analysis.
 *   Pro:    + prop firm mode, condition alerts (and later the cloud bot and the AI journal coach).
 * Without a tier the free part stays open: the course's free chapters, Demo trade, the hand-written journal, the chart.
 */
export type Tier = "SIGNAL" | "ROBOT" | "PRO";
export const TIERS: Tier[] = ["SIGNAL", "ROBOT", "PRO"];
const RANK: Record<Tier, number> = { SIGNAL: 1, ROBOT: 2, PRO: 3 };

export const isTier = (v: unknown): v is Tier => typeof v === "string" && Object.hasOwn(RANK, v);
export const atLeast = (have: Tier, need: Tier) => RANK[have] >= RANK[need];

/** Every paid feature and the lowest tier that opens it. */
export const FEATURE_TIER = {
  signals: "SIGNAL", // Telegram signals, Setup, Today, explanations, briefs, calendar, signal history
  alerts: "SIGNAL", // price and level alerts
  paidLessons: "SIGNAL", // course chapters 8–9
  demoBot: "SIGNAL", // the robot on a Demo trade account
  robot: "ROBOT", // XauBot on the member's MT5 account
  robotJournal: "ROBOT", // the robot's trades in the journal, with the performance breakdown
  robotHealth: "ROBOT", // notices when the robot stops or goes quiet
  propFirm: "PRO", // prop firm limits for the robot
  conditionAlerts: "PRO", // alerts on conditions (bias flips, setups forming...)
} as const satisfies Record<string, Tier>;
export type Feature = keyof typeof FEATURE_TIER;

type Who = { role: "USER" | "ADMIN"; accessUntil: Date | null; tier?: string | null };

/**
 * The tier open to this user now: their tier while access runs, Pro for admins, null otherwise.
 * Access written before tiers existed (no tier) opened everything, so it counts as Pro until it ends.
 */
export function tierOf(user: Who, now: Date): Tier | null {
  if (user.role === "ADMIN") return "PRO";
  if (!user.accessUntil || user.accessUntil.getTime() <= now.getTime()) return null;
  return isTier(user.tier) ? user.tier : "PRO";
}

/** Whether this user may use the feature now. */
export function can(user: Who, feature: Feature, now: Date): boolean {
  const tier = tierOf(user, now);
  return tier !== null && atLeast(tier, FEATURE_TIER[feature]);
}
