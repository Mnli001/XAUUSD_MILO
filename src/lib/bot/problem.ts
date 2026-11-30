import type { T } from "../i18n";

/** A started robot's problem, worked out from its bot_live row alone (no server imports: the Robot page shows it too). */
export type Problem = "OFFLINE" | "ALGO_OFF" | "LOSS_STOP" | "OLD_ROBOT";
/** No report for this long from a running robot: MT5 is off or its internet is down. */
export const OFFLINE_AFTER_MS = 5 * 6e4;
/** Robot run stops for a loss limit. RISK_DAILY / RISK_MAX are not here: the risk manager (lib/risk) already tells the member once. */
const LOSS_STOPS = ["DAILY_LOSS", "MAX_LOSS"];
/** Web stops that leave a robot the member started not trading; a stop by hand or any other reason is not watched. */
export const WATCHED_STOPS = ["OLD_ROBOT", ...LOSS_STOPS];
/** XauBot's own loss guards (status.guard): the bot stays RUNNING on the web, the robot enters nothing. */
const LOSS_GUARDS = ["LOSS_DAY", "LOSS_DD"];
/** XauBot names this in its reason (EntryBlockedWhy) when TERMINAL/MQL trade is off or the symbol is closed to new trades. */
const ALGO_OFF_TEXT = ["Algo Trading унтраалттай", "Algo Trading is off"]; // i18n-ok: matched against the robot's report, in either language

/** algo: the robot's own trade-allowed flag (v3.97+, every report); null from older robots, which only say it in their reason. */
type BotFacts = { state: string; stopReason: string | null; startedAt: Date | null; lastSeenAt: Date | null; reason: string | null; guard: string | null; algo?: number | null };

/** The robot's problem now, or null when it is fine or not one the member started (see WATCHED_STOPS). */
export function botProblem(b: BotFacts, now: Date): Problem | null {
  if (b.state !== "RUNNING") return b.stopReason === "OLD_ROBOT" ? "OLD_ROBOT" : LOSS_STOPS.includes(b.stopReason ?? "") ? "LOSS_STOP" : null;
  const seen = b.lastSeenAt ?? b.startedAt;
  if (seen && now.getTime() - seen.getTime() > OFFLINE_AFTER_MS) return "OFFLINE";
  if (LOSS_GUARDS.includes(b.guard ?? "")) return "LOSS_STOP";
  if (b.algo != null) return b.algo === 0 ? "ALGO_OFF" : null;
  if (b.reason && ALGO_OFF_TEXT.some((x) => b.reason!.includes(x))) return "ALGO_OFF";
  return null;
}

/** What is wrong and what to do, one line (the Robot page's status card shows it too). */
export const problemText = (t: T, p: Problem): string => ({
  OFFLINE: t("MT5 унтарсан эсвэл интернэт тасарсан — MT5-аа асаана уу", "MT5 is off or its internet is down — turn MT5 back on"),
  ALGO_OFF: t("MT5 дээр Algo Trading унтраалттай эсвэл брокер арилжаа хаасан — MT5-ын дээд талын Algo Trading товчийг асаана уу", "Algo Trading is off in MT5 or the broker has closed trading — switch on the Algo Trading button at the top of MT5"),
  LOSS_STOP: t("алдагдлын хязгаарт хүрч robot шинэ арилжаа нээхгүй байна — Robot хуудаснаас дэлгэрэнгүйг харна уу", "a loss limit was reached and the robot opens no new trades — see the Robot page for details"),
  OLD_ROBOT: t("robot-ын файл хуучин — Robot хуудаснаас шинэ XauBot.ex5 татаж солиод Start дарна уу", "the robot file is old — download the new XauBot.ex5 from the Robot page, replace it and press Start"),
}[p]);
