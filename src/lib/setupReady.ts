import "./i18n.server";
import { asc, isNotNull } from "drizzle-orm";
import { db, schema } from "./db";
import { prefsOf } from "./prefsDb";
import { deliver, esc, telegramTiming } from "./telegram";
import { getSetupsCached, type Setup } from "./setup/build";
import { hourUtc, ruleOf, type SessionId } from "./setup/sessionRules";
import { wantsBrief } from "./brief";
import { claim } from "./watch";
import { MN_VIEWER, viewer, type Viewer } from "./viewer";

/**
 * "Setup ready" alerts: once a session's range has closed, one short Telegram message per rule and day saying what
 * the live reading (getSetups → rangeSetup) now waits for, or why that session is out today. At most three a day, to
 * the morning brief's audience (/brief off turns these off too). Built from the reading, never from rules of its own.
 */
export type ReadySetup = Pick<Setup, "id" | "status" | "side" | "headline" | "band" | "checks" | "entry"> &
  Partial<Pick<Setup, "window" | "stale" | "result" | "trends">>;
export type ReadyView = { setups: ReadySetup[]; trend?: { daily: number | null; h4: number | null } };

const SEND_GAP_MS = 40; // under Telegram's 30 messages a second
const px = (v: number) => v.toFixed(2);

const nameOf = (id: SessionId, v: Viewer) =>
  id === "asian-breakout" ? v.t("Азийн хүрээний setup", "Asian range setup")
  : id === "ny-open-breakout" ? v.t("Нью-Йоркийн нээлтийн setup", "New York opening setup")
  : v.t("Нью-Йоркийн хоёр дахь цагийн setup", "New York second-hour setup");

export const readyKey = (id: SessionId, now: Date) => `ready:${id}:${now.toISOString().slice(0, 10)}`;
const weekday = (now: Date) => { const d = now.getUTCDay(); return d >= 1 && d <= 5; };

/**
 * The alert for one rule's reading at `now` (Telegram HTML), or null when there is nothing to say yet: before the range
 * closes, after the entry window, on a stale feed, or once a breakout has happened (the signal itself says that).
 * `daily` is the daily trend score now, for the New York rules' minimum strength.
 */
export function readyText(s: ReadySetup, daily: number | null, now: Date, v: Viewer = MN_VIEWER): string | null {
  const { t } = v;
  const rule = ruleOf(s.id);
  if (!rule || !s.window || s.stale || !weekday(now)) return null;
  const hour = (now.getTime() - Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())) / 36e5;
  if (hour < s.window.rangeTo || hour >= s.window.entryTo) return null;
  if (s.status === "FORMING" || s.status === "ACTIVE" || s.result !== undefined || (s.status === "OFF" && s.entry !== null)) return null;
  // An OFF reading's first three checks are the range and the two trends; a fourth means a breakout already decided the day.
  if (s.status === "OFF" && s.checks.length > 3) return null;
  const at = (h: number) => v.ub(hourUtc((h + 8) % 24)); // a rule's UTC hour on the viewer's clock
  const name = nameOf(s.id, v);
  const out = (reason: string) => `⏸ ${esc(t(`${name} өнөөдөр орохгүй: ${reason}`, `No ${name} today: ${reason}`))}`;

  if (s.status === "WATCH" && !s.side) {
    // the daily trend is set for the day, but the 4-hour one can still turn inside the entry window
    if (s.trends?.daily) return `⏸ ${esc(t(`${name} одоогоор орохгүй: ${s.headline}. Орох цонх ${at(rule.entryTo)} хүртэл, 4 цагийн trend эргэвэл боломжтой.`, `No ${name} for now: ${s.headline}. Possible if the 4-hour trend turns before ${at(rule.entryTo)}.`))}`;
    return out(s.headline);
  }
  if (s.status === "OFF") return out(s.headline);
  if (s.status !== "WATCH" || !s.side || !s.band) return null;
  const strength = Math.round(Math.abs(daily ?? 0));
  if (rule.minDailyScore > 0 && strength < rule.minDailyScore) {
    return out(t(`өдрийн trend-ийн хүч ${strength} < ${rule.minDailyScore}`, `daily trend strength ${strength} < ${rule.minDailyScore}`));
  }
  const buy = s.side === "BUY";
  const level = px(buy ? s.band.high : s.band.low);
  const dir = buy ? t("дээш", "up") : t("доош", "down");
  return [
    `⏳ <b>${esc(t(`${name} бэлэн`, `${name} ready`))}</b> · ${esc(`${at(rule.rangeTo)} (${v.zone})`)}`,
    esc(t(`Хүрээ: ${px(s.band.low)} – ${px(s.band.high)}`, `Range: ${px(s.band.low)} – ${px(s.band.high)}`)),
    esc(t(`Өдрийн, 4 цагийн trend: ${dir}`, `Daily and 4-hour trend: ${dir}`)),
    `👉 ${esc(buy
      ? t(`15 минутын лаа ${level}-аас дээш хаагдвал BUY дохио гарна (${at(rule.entryTo)} хүртэл)`, `A BUY signal fires if a 15-minute candle closes above ${level} (until ${at(rule.entryTo)})`)
      : t(`15 минутын лаа ${level}-аас доош хаагдвал SELL дохио гарна (${at(rule.entryTo)} хүртэл)`, `A SELL signal fires if a 15-minute candle closes below ${level} (until ${at(rule.entryTo)})`))}`,
    esc(t(`Stop: хүрээний дунд · Target: ${rule.rr}R`, `Stop: the middle of the range · Target: ${rule.rr}R`)),
  ].join("\n");
}

/**
 * Sends each rule's alert once per UTC day (claimed in app_state as ready:<rule>:<date>, so a restart or a second runner
 * never repeats it), on weekdays, to every member who gets the morning brief. Returns how many messages went out.
 */
export async function sendSetupReady(now: Date, opts: { send?: (chat: string, html: string) => Promise<boolean>; load?: (now: Date, v: Viewer) => Promise<ReadyView> } = {}): Promise<number> {
  if (!weekday(now)) return 0;
  const send = opts.send ?? deliver;
  const load = opts.load ?? getSetupsCached;
  const base = await load(now, MN_VIEWER);
  const due: SessionId[] = [];
  for (const s of base.setups) {
    if (readyText(s, base.trend?.daily ?? null, now) !== null && (await claim(readyKey(s.id, now), now.toISOString(), now))) due.push(s.id);
  }
  if (!due.length) return 0;
  const readings = new Map<string, Promise<ReadyView>>([[`${MN_VIEWER.locale}|${MN_VIEWER.timeZone}`, Promise.resolve(base)]]);
  const users = await db.select().from(schema.users).where(isNotNull(schema.users.telegramChatId)).orderBy(asc(schema.users.createdAt));
  const chats = new Set<string>();
  let sent = 0;
  for (const u of users) {
    if (!wantsBrief(u, now) || chats.has(u.telegramChatId!)) continue;
    chats.add(u.telegramChatId!);
    const v = viewer(prefsOf(u));
    const key = `${v.locale}|${v.timeZone}`;
    if (!readings.has(key)) readings.set(key, load(now, v));
    const view = await readings.get(key)!;
    for (const id of due) {
      const s = view.setups.find((x) => x.id === id);
      const html = s ? readyText(s, view.trend?.daily ?? null, now, v) : null;
      if (!html) continue;
      try {
        if (await send(u.telegramChatId!, html)) sent++;
      } catch (e) {
        console.warn(`[ready] could not send to one chat: ${e instanceof Error ? e.message : e}`);
      }
      await telegramTiming.sleep(SEND_GAP_MS);
    }
  }
  return sent;
}
