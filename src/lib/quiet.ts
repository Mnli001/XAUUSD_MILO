import { eq } from "drizzle-orm";
import { db, schema } from "./db";
import { parseTimeZone } from "./prefs";

/**
 * Quiet hours: a span of the day, in the user's own time zone, in which Telegram messages still arrive but silently
 * (no sound) and no phone push is sent. The hours may run past midnight (23 → 7).
 */
type Quiet = { quietFrom: number | null; quietTo: number | null };

const hourIn = (now: Date, timeZone: string) => Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone }).format(now));

export function isQuiet(q: Quiet, timeZone: string, now: Date): boolean {
  const { quietFrom: from, quietTo: to } = q;
  if (from === null || to === null || from === to) return false;
  const h = hourIn(now, parseTimeZone(timeZone));
  return from < to ? h >= from && h < to : h >= from || h < to;
}

const validHour = (h: number) => Number.isInteger(h) && h >= 0 && h <= 23;

export async function saveQuietHours(userId: string, input: { on: boolean; from: number; to: number }): Promise<{ error?: "hours" }> {
  if (input.on && (!validHour(input.from) || !validHour(input.to) || input.from === input.to)) return { error: "hours" };
  await db.update(schema.users).set(input.on ? { quietFrom: input.from, quietTo: input.to } : { quietFrom: null, quietTo: null }).where(eq(schema.users.id, userId));
  return {};
}

const cols = { quietFrom: schema.users.quietFrom, quietTo: schema.users.quietTo, timeZone: schema.users.timeZone };

/** Whether a Telegram chat's owner is in quiet hours now (an unknown chat never is). */
export async function quietForChat(chatId: string, now = new Date()): Promise<boolean> {
  const [u] = await db.select(cols).from(schema.users).where(eq(schema.users.telegramChatId, chatId)).limit(1);
  return u ? isQuiet(u, u.timeZone, now) : false;
}

export async function quietForUser(userId: string, now = new Date()): Promise<boolean> {
  const [u] = await db.select(cols).from(schema.users).where(eq(schema.users.id, userId)).limit(1);
  return u ? isQuiet(u, u.timeZone, now) : false;
}
