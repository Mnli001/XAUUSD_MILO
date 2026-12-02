import "../i18n.server";
import { and, eq, gte, inArray, like, lt, notInArray, or, sql } from "drizzle-orm";
import { db, schema } from "../db";
import type { User } from "../db/schema";
import { can } from "../tiers";
import type { T } from "../i18n";
import { botProblem, problemText, WATCHED_STOPS, type Problem } from "./problem";
import { prefsOf } from "../prefsDb";
import { viewer } from "../viewer";
import { deliver, esc } from "../telegram";
import { sendPush, type PushMessage } from "../push";
import { claim, justReopened, marketOpen } from "../watch";
import { toAdmins } from "../monitor";
import { ENTRY_FRESH_MS } from "../setup/build";
import { SESSION_IDS } from "../setup/sessionRules";

/**
 * Robot health notices: when a started robot has a problem its owner gets one message, and one more when it clears;
 * a setup signal the robot could not take is told once per signal. Checked every minute by the scheduler, from what
 * the robots last reported (a dead robot cannot report itself), only while gold trades.
 */
/** The one switch. shortcut: on for every member; tie it to the Robot plan here once that plan exists. */
export const ROBOT_HEALTH_ALERTS = true;

/** More than half of at least this many running robots offline at once is our outage, not theirs: the admins are told instead. */
export const MASS_MIN_BOTS = 4;

type Send = (chat: string, html: string) => Promise<boolean>;
type Push = (userId: string, msg: PushMessage) => Promise<number>;
export type HealthDeps = { send?: Send; push?: Push };

const masked = (login: string) => (login ? ` ••••${login.slice(-4)}` : "");
const stateKey = (userId: string, login: string) => `bot_health:${userId}:${login}`;
const MASS_KEY = "bot_mass_offline";

/** Telegram when linked, otherwise a push to the member's devices. */
async function tell(u: User, html: string, tag: string, deps: HealthDeps): Promise<boolean> {
  if (u.telegramChatId) return (deps.send ?? deliver)(u.telegramChatId, html).catch(() => false);
  const [title, ...rest] = html.split("\n").map((l) => l.replace(/<[^>]+>/g, ""));
  return ((await (deps.push ?? sendPush)(u.id, { title, body: rest.join(" "), url: "/bot", tag }).catch(() => 0)) > 0);
}

const problemMsg = (t: T, p: Problem, login: string) => `⚠️ <b>${t("Robot-д асуудал гарлаа", "Your robot has a problem")}${masked(login)}</b>\n${esc(problemText(t, p))}`;
const backMsg = (t: T, login: string) => `✅ <b>${t("Robot хэвийн ажиллаж байна", "Your robot is back to normal")}${masked(login)}</b>`;
const skipMsg = (t: T, s: { name: string; side: string; entry: number }, why: string) =>
  `⏭ ${t(`<b>Энэ дохиог алгаслаа</b>, учир нь ${why}`, `<b>This signal was skipped</b> because ${why}`)}\n${esc(s.side)} · ${esc(s.name)} · ${s.entry.toFixed(2)}`;

/** Runs every minute. Returns how many messages went to members. */
export async function checkRobotHealth(now: Date, deps: HealthDeps = {}): Promise<number> {
  if (!ROBOT_HEALTH_ALERTS || !marketOpen(now) || justReopened(now)) return 0;
  const bl = schema.botLive, as = schema.appState;
  const rows = (await db.select({
    userId: bl.userId, login: bl.login, state: bl.state, stopReason: bl.stopReason, startedAt: bl.startedAt, lastSeenAt: bl.lastSeenAt,
    reason: sql<string | null>`${bl.status}->>'reason'`, guard: sql<string | null>`${bl.status}->>'guard'`, algo: sql<number | null>`(${bl.status}->>'algo')::int`, user: schema.users,
  }).from(bl).innerJoin(schema.users, eq(schema.users.id, bl.userId))
    .where(or(eq(bl.state, "RUNNING"), inArray(bl.stopReason, WATCHED_STOPS)))).filter((r) => can(r.user, "robotHealth", now));
  const bots = rows.map((r) => ({ ...r, key: stateKey(r.userId, r.login), problem: botProblem(r, now) }));

  const running = bots.filter((b) => b.state === "RUNNING");
  const offline = running.filter((b) => b.problem === "OFFLINE").length;
  const mass = running.length >= MASS_MIN_BOTS && offline * 2 > running.length;
  if (mass && (await claim(MASS_KEY, now.toISOString(), now))) {
    await toAdmins((t) => t(`⚠️ <b>Олон robot зэрэг тасарлаа</b>\n${offline}/${running.length} robot 5 минутаас удаан sync хийгээгүй. Сайт эсвэл холболт унасан байж магадгүй тул хэрэглэгчдэд мэдэгдэл явуулаагүй.`, `⚠️ <b>Many robots went offline at once</b>\n${offline}/${running.length} robots have not synced for over 5 minutes. The site or its connection may be down, so members were not told.`), deps.send ?? deliver);
  } else if (!mass && (await db.delete(as).where(eq(as.key, MASS_KEY)).returning()).length) {
    await toAdmins((t) => t("✅ Robot-ууд дахин sync хийж байна.", "✅ Robots are syncing again."), deps.send ?? deliver);
  }
  const muted = (b: (typeof bots)[number]) => mass && b.problem === "OFFLINE";

  let sent = 0;
  // A robot no longer watched (stopped by hand, access ended) is forgotten without a message.
  await db.delete(as).where(and(like(as.key, "bot_health:%"), bots.length ? notInArray(as.key, bots.map((b) => b.key)) : undefined));
  await db.delete(as).where(and(like(as.key, "bot_skip:%"), lt(as.updatedAt, new Date(now.getTime() - 2 * 864e5)))); // a signal's skip notes outlive it
  const told = new Map((await db.select({ key: as.key, value: as.value }).from(as).where(like(as.key, "bot_health:%"))).map((r) => [r.key, r.value]));
  for (const b of bots) {
    if (muted(b)) continue;
    const was = told.get(b.key) ?? null;
    // an older robot (no algo field) names Algo Trading only while it has an order to take: silence about it is not a recovery
    if (!b.problem && was === "ALGO_OFF" && b.algo == null && !b.reason?.includes("Setup:")) continue;
    if (b.problem === was) continue;
    const moved = b.problem && !was ? await db.insert(as).values({ key: b.key, value: b.problem, updatedAt: now }).onConflictDoNothing().returning()
      : b.problem ? await db.update(as).set({ value: b.problem, updatedAt: now }).where(and(eq(as.key, b.key), eq(as.value, was!))).returning()
      : await db.delete(as).where(and(eq(as.key, b.key), eq(as.value, was!))).returning();
    if (!moved.length) continue; // another instance told it
    const { t } = viewer(prefsOf(b.user));
    if (await tell(b.user, b.problem ? problemMsg(t, b.problem, b.login) : backMsg(t, b.login), `bot-health-${b.login}`, deps)) sent++;
  }

  // Setup signals a robot could not take: told at once when its robot has a problem, or once ENTRY_FRESH_MS passed untaken.
  const sg = schema.signals, be = schema.botEntries;
  const ENTRY_SLACK_MS = 15 * 6e4; // a robot can enter a few seconds before the signal row is written
  const signals = await db.select().from(sg).where(and(gte(sg.createdAt, new Date(now.getTime() - ENTRY_FRESH_MS - 30 * 6e4)), gte(sg.sentTo, 0), inArray(sg.setupId, [...SESSION_IDS])));
  if (!signals.length) return sent;
  const from = Math.min(...signals.map((s) => s.createdAt.getTime())) - ENTRY_SLACK_MS;
  const entries = await db.select({ userId: be.userId, login: be.login, side: be.side, openedAt: be.openedAt }).from(be).where(gte(be.openedAt, new Date(from)));
  for (const s of signals) {
    const deadline = s.createdAt.getTime() + ENTRY_FRESH_MS;
    for (const b of bots) {
      if (b.problem === "LOSS_STOP" || muted(b) || (b.startedAt && b.startedAt.getTime() >= deadline)) continue;
      // shortcut: any entry on the signal's side in its window counts as taken (reports carry no order id); match the
      // "xau-r:<exit>:<id>" comment once the robot reports it
      const taken = entries.some((e) => e.userId === b.userId && e.login === b.login && e.side === s.side && e.openedAt.getTime() >= s.createdAt.getTime() - ENTRY_SLACK_MS && e.openedAt.getTime() <= deadline);
      if (taken) continue;
      const { t } = viewer(prefsOf(b.user));
      const why = b.problem ? esc(problemText(t, b.problem))
        : now.getTime() >= deadline ? t("robot 30 минутын дотор арилжаа нээгээгүй", "the robot did not open the trade within 30 minutes") + (b.reason ? `\n${t("Robot-ын тайлбар", "The robot said")}: ${esc(b.reason.slice(0, 200))}` : "")
        : null;
      if (!why || !(await claim(`bot_skip:${s.id}:${b.userId}`, now.toISOString(), now))) continue;
      if (await tell(b.user, skipMsg(t, s, why), `bot-skip-${s.id}`, deps)) sent++;
    }
  }
  return sent;
}
