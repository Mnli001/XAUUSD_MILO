import { FredCalendar } from "./data/fredCalendar";
import { ingestCalendar } from "./ingest/calendar";
import { SYMBOL } from "./ingest/prices";
import { ensureAdmin } from "./users";
import { runTelegramJobs } from "./signals";
import { sendWeeklyReport, watchFeed } from "./watch";
import { sendMorningBrief } from "./brief";
import { sendSetupReady } from "./setupReady";
import { checkPriceAlerts } from "./priceAlerts";
import { checkConditionAlerts } from "./conditionAlerts";
import { ingestMacro } from "./ingest/macro";
import { hasMacroData } from "./drivers";
import { fillActuals, recordMoves } from "./ingest/actuals";
import { loadCandles as loadStored } from "./ingest/prices";
import { db, schema } from "./db";
import { count } from "drizzle-orm";
import { pruneRateLimits } from "./rateLimit";
import { runExclusive } from "./jobLock";
import { sweepPayments } from "./payments";
import { startBackupFeed } from "./backupFeed";
import { beat, reportError, watchFeedMode } from "./monitor";
import { sendDailyBackup } from "./backup";
import { sendMonthlyReport } from "./monthly";
import { reviewMethods } from "./methods";
import { checkRobotHealth } from "./bot/health";

export type Job = "fast" | "hourly" | "calendar";
/** When each job last ran: fast = the start of its quarter hour (epoch ms), hourly = "YYYY-MM-DDTHH", calendar = "YYYY-MM-DD" (UTC). */
export type SchedulerState = { fast: number | null; hourly: string | null; calendar: string | null };

const QUARTER_MS = 15 * 60 * 1000;
/** The 15-minute job runs this long after each quarter hour; the feed robot has sent the bar that just closed by then. */
export const FAST_OFFSET_MS = 60 * 1000;

/** The quarter hour whose closed bar a run at `now` reads (its start, epoch ms). */
export const quarterOf = (now: Date) => Math.floor((now.getTime() - FAST_OFFSET_MS) / QUARTER_MS) * QUARTER_MS;

/**
 * Which jobs should start now, in the order they must run. The 15-minute job runs once per quarter hour, from one
 * minute after it (:01, :16, :31, :46), so the bar that just closed is in. The hourly job (housekeeping, release
 * figures) runs from the same minute. Candles come from the MT5 feed robot (/api/feed/candles), not from these jobs.
 */
export function dueJobs(now: Date, s: SchedulerState): Job[] {
  const iso = now.toISOString();
  const due: Job[] = [];
  if (s.hourly === null || (s.hourly !== iso.slice(0, 13) && now.getUTCMinutes() >= 1)) due.push("hourly");
  const q = quarterOf(now);
  if (s.fast === null || q > s.fast) due.push("fast");
  if (s.calendar !== iso.slice(0, 10)) due.push("calendar");
  return due;
}

/** One job's work. Exported for tests; the scheduler calls it through runJob, under the job's lock. */
export async function run(job: Job, now: Date): Promise<void> {
  const fredKey = process.env.FRED_API_KEY;
  if (job === "calendar") {
    if (fredKey) console.log("[scheduler] calendar", JSON.stringify(await ingestCalendar(new FredCalendar(fredKey), now)));
    // the dollar, real yields and gold futures positioning, for the drivers page (a short window once history is in)
    try { console.log("[scheduler] macro", JSON.stringify(await ingestMacro(fredKey, now, (await hasMacroData()) ? 30 : 400))); } catch (e) { console.error("[scheduler] macro failed", e); }
    // the day's database backup, to the admins on Telegram (08:00 Ulaanbaatar); BACKUP=off turns it off
    if (process.env.BACKUP !== "off") {
      try { const n = await sendDailyBackup(now); console.log(`[scheduler] backup sent to ${n} admin(s)`); if (!n) void reportError(new Error("backup made but no admin with Telegram received it"), "daily backup"); }
      catch (e) { console.error("[scheduler] backup failed", e); void reportError(e, "daily backup"); }
    }
    return;
  }
  if (job === "hourly") {
    // sign-in and other attempt counters whose window ended a day ago
    try { await pruneRateLimits(now); } catch (e) { console.error("[scheduler] rate limit prune failed", e); }
    try { const n = await sweepPayments(now); if (n) console.log(`[scheduler] ${n} late payment(s) activated`); } catch (e) { console.error("[scheduler] payment sweep failed", e); }
    // paper methods: a bad live record stops one (the reserve takes its place), a proven one is promoted
    try { const n = await reviewMethods(now); if (n) console.log(`[scheduler] ${n} paper method(s) promoted or stopped`); } catch (e) { console.error("[scheduler] method review failed", e); }
  }
  if (job === "hourly") {
    // release figures from FRED once they are out, and gold's move after each release
    try { const n = await fillActuals(fredKey, now); if (n) console.log(`[scheduler] ${n} release figure(s) filled`); } catch (e) { console.error("[scheduler] actuals failed", e); }
    try { await recordMoves(now); } catch (e) { console.error("[scheduler] release moves failed", e); }
  }
  // the bar that just closed may have completed a setup (the feed endpoint already ran this; here as a backstop),
  // and a release may be coming: tell the people who asked to be told
  if (job === "fast") {
    const { signals, news } = await runTelegramJobs(now, true);
    if (signals || news) console.log(`[scheduler] signals: ${signals} new, news alerts: ${news}`);
    // price alerts on the bar that just closed, so they still fire when no robot is sending live prices
    try {
      const [bar] = await loadStored(SYMBOL, "15min", 1);
      if (bar) { const n = await checkPriceAlerts({ high: bar.high, low: bar.low, price: bar.close, at: new Date(bar.time.getTime() + 15 * 6e4), from: bar.time }); if (n) console.log(`[scheduler] ${n} price alert(s) fired`); }
    } catch (e) { console.error("[scheduler] price alerts failed", e); }
    try { const n = await checkConditionAlerts(now); if (n) console.log(`[scheduler] ${n} condition alert(s) fired`); } catch (e) { console.error("[scheduler] condition alerts failed", e); }
    try { const f = await watchFeed(now); if (f) console.log(`[scheduler] price feed ${f}`); } catch (e) { console.error("[scheduler] feed watch failed", e); }
    try { const n = await sendWeeklyReport(now); if (n) console.log(`[scheduler] weekly report sent to ${n}`); } catch (e) { console.error("[scheduler] weekly report failed", e); }
    try { const n = await sendMonthlyReport(now); if (n) console.log(`[scheduler] monthly report sent to ${n}`); } catch (e) { console.error("[scheduler] monthly report failed", e); }
    // 08:00 Ulaanbaatar on weekdays: the morning brief, once a day (the first 15-minute run after 00:00 UTC, after the daily bar is in)
    try { const n = await sendMorningBrief(now); if (n) console.log(`[scheduler] morning brief sent to ${n}`); } catch (e) { console.error("[scheduler] morning brief failed", e); }
    // each session's range has closed: what its setup now waits for, or why it is out today (once per rule and day)
    try { const n = await sendSetupReady(now); if (n) console.log(`[scheduler] setup ready: ${n} message(s)`); } catch (e) { console.error("[scheduler] setup ready failed", e); }
  }
}

/** First start: create the admin, and on an empty calendar three years of release dates. Price history comes from the feed robot. */
export async function bootstrap(): Promise<void> {
  const admin = await ensureAdmin(process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD);
  console.log(`[bootstrap] admin: ${admin}`);
  const fredKey = process.env.FRED_API_KEY;
  const [{ c }] = await db.select({ c: count() }).from(schema.economicEvents);
  if (!fredKey || c > 0) return;
  console.log("[bootstrap] calendar", JSON.stringify(await ingestCalendar(new FredCalendar(fredKey), new Date(), 1100)));
}

/** The slot a job runs for at `now`, as SchedulerState records it. */
export const slotOf = (job: Job, now: Date): string =>
  job === "fast" ? String(quarterOf(now)) : job === "hourly" ? now.toISOString().slice(0, 13) : now.toISOString().slice(0, 10);

/**
 * Runs a due job unless another server instance is running it now or already ran it for this slot
 * (pg advisory lock + the slot kept in app_state, see jobLock.ts).
 */
export async function runJob(job: Job, now: Date, work: (job: Job, now: Date) => Promise<void> = run): Promise<"ran" | "busy" | "done"> {
  const outcome = await runExclusive(job, slotOf(job, now), () => work(job, now));
  if (outcome !== "ran") console.log(`[scheduler] ${job} skipped: ${outcome === "busy" ? "running on another instance" : "already ran for this slot"}`);
  return outcome;
}

let started = false;

/** In-process replacement for external cron services. Enabled with ENABLE_SCHEDULER=1 on an always-on server. */
export function startScheduler(): void {
  if (started) return;
  started = true;
  const state: SchedulerState = { fast: null, hourly: null, calendar: null };
  let busy = false;
  const tick = async () => {
    if (busy) return;
    busy = true;
    try {
      const now = new Date();
      for (const job of dueJobs(now, state)) {
        // mark first, so a failing job waits for its next slot instead of retrying every minute
        if (job === "fast") state.fast = quarterOf(now);
        else if (job === "hourly") state.hourly = now.toISOString().slice(0, 13);
        else state.calendar = now.toISOString().slice(0, 10);
        try { await runJob(job, now); } catch (e) { console.error(`[scheduler] ${job} error`, e); void reportError(e, `scheduler ${job}`); }
      }
      // proof of life for /api/health, and a note to the admins when the live price source changes
      try { await beat(new Date()); } catch (e) { console.error("[scheduler] beat failed", e); }
      try { const m = await watchFeedMode(new Date()); if (m) console.log(`[scheduler] live price now from ${m}`); } catch (e) { console.error("[scheduler] feed mode watch failed", e); }
      // members' robots: offline, Algo Trading off, a loss stop, an old file, a signal not taken
      try { const n = await checkRobotHealth(new Date()); if (n) console.log(`[scheduler] ${n} robot health notice(s)`); } catch (e) { console.error("[scheduler] robot health failed", e); }
    } finally {
      busy = false;
    }
  };
  console.log("[scheduler] started");
  startBackupFeed(); // the live price from a second source while MT5 is offline
  // one instance does the first-start work; another one starting meanwhile goes straight to its ticks
  runExclusive("bootstrap", null, bootstrap)
    .then((o) => { if (o === "busy") console.log("[bootstrap] running on another instance"); })
    .catch((e) => console.error("[bootstrap] error", e))
    .finally(() => { void tick(); setInterval(tick, 60_000); });
}
