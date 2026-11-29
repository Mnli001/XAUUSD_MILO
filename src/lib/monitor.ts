import "./i18n.server";
import { and, eq, isNotNull, sql } from "drizzle-orm";
import { db, schema } from "./db";
import { deliver, esc } from "./telegram";
import { prefsOf } from "./prefsDb";
import { viewer } from "./viewer";
import { feedMode } from "./feed";
import { marketOpen } from "./watch";

/**
 * Watches that tell the admins on Telegram when something breaks, before a user has to: the live price source changing
 * (MT5 → backup → nothing and back), server errors, and a /api/health answer for an outside uptime monitor, which is
 * the only thing that can notice the whole site or its scheduler being down.
 */
type Send = (chat: string, html: string) => Promise<boolean>;
type T = (mn: string, en: string) => string;

export async function toAdmins(text: (t: T) => string, send: Send): Promise<number> {
  const admins = await db.select().from(schema.users).where(and(eq(schema.users.role, "ADMIN"), isNotNull(schema.users.telegramChatId)));
  let n = 0;
  for (const a of admins) if (await send(a.telegramChatId!, text(viewer(prefsOf(a)).t)).catch(() => false)) n++;
  return n;
}

const getState = async (key: string) => (await db.select().from(schema.appState).where(eq(schema.appState.key, key)).limit(1))[0]?.value ?? null;
const putState = (key: string, value: string, now: Date) =>
  db.insert(schema.appState).values({ key, value, updatedAt: now }).onConflictDoUpdate({ target: schema.appState.key, set: { value, updatedAt: now } });

// ── the live price source ──────────────────────────────────────────────────────────────────────────────────────────

/** A new source must hold this long before it is told: MT5 missing a few reports is not an outage. */
export const FEED_SETTLE_MS = 2 * 60_000;
type Mode = "mt5" | "backup" | "down" | "closed";

const modeText: Record<Exclude<Mode, "closed">, (t: T) => string> = {
  backup: (t) => t("⚠️ <b>MT5 feed тасарлаа</b>\nLive үнийг нөөц эх үүсвэрээс авч байгаа тул Demo trade, web bot, үнийн сэрэмжлүүлэг үргэлжилж байна. Харин шинэ лаа зөвхөн MT5 feed роботоос ирдэг тул chart-ын шинэ лаа, setup дохио MT5 эргэж ирэх хүртэл зогсоно. VPS дээрх MT5, XauFeed-ийг шалгана уу.", "⚠️ <b>The MT5 feed stopped</b>\nThe live price now comes from the backup source, so Demo trade, the web bot and price alerts carry on. New candles come only from the MT5 feed robot, so new chart candles and setup signals pause until it is back. Check MT5 and XauFeed on the VPS."),
  down: (t) => t("🛑 <b>Live үнэ бүрэн тасарлаа</b>\nMT5 ч, нөөц эх үүсвэр ч үнэ өгөхгүй байна. Demo trade, web bot, шинэ лаа, setup дохио бүгд зогссон. VPS дээрх MT5, XauFeed-ийг шалгана уу.", "🛑 <b>The live price is gone</b>\nNeither MT5 nor the backup source gives a price. Demo trade, the web bot, new candles and setup signals are all paused. Check MT5 and XauFeed on the VPS."),
  mt5: (t) => t("✅ MT5-ын live үнэ дахин ирж байна.", "✅ The MT5 live price is back."),
};

/**
 * Called every minute. Remembers where the live price comes from (app_state feed_mode) and tells the admins when that
 * changes and the change has held FEED_SETTLE_MS. Market close and the return of MT5 after it are not told.
 * Returns the mode that was told, or null.
 */
export async function watchFeedMode(now: Date, send: Send = deliver): Promise<Mode | null> {
  const mode: Mode = marketOpen(now) ? await feedMode(now) : "closed";
  const told = await getState("feed_mode");
  if (told === null) { await putState("feed_mode", mode, now); return null; }
  if (told === mode) { await db.delete(schema.appState).where(eq(schema.appState.key, "feed_mode_next")); return null; }
  const next = await getState("feed_mode_next");
  const [nextMode, since] = next?.split("|") ?? [];
  if (nextMode !== mode) { await putState("feed_mode_next", `${mode}|${now.toISOString()}`, now); return null; }
  if (now.getTime() - new Date(since).getTime() < FEED_SETTLE_MS) return null;
  // one instance moves the state on; only that one tells
  const moved = await db.update(schema.appState).set({ value: mode, updatedAt: now })
    .where(and(eq(schema.appState.key, "feed_mode"), eq(schema.appState.value, told))).returning({ key: schema.appState.key });
  await db.delete(schema.appState).where(eq(schema.appState.key, "feed_mode_next"));
  if (!moved.length || mode === "closed" || (told === "closed" && mode === "mt5")) return null;
  await toAdmins(modeText[mode], send);
  return mode;
}

// ── server errors ──────────────────────────────────────────────────────────────────────────────────────────────────

const ERROR_REPEAT_MS = 60 * 60_000;
const ERROR_CAP_PER_HOUR = 10;
const seen = new Map<string, number>();
let window = { start: 0, count: 0 };
export const resetErrorMemory = () => { seen.clear(); window = { start: 0, count: 0 }; };

/** Next.js throws these on purpose (redirect(), notFound(), dynamic rendering); they are not failures. */
const controlFlow = (e: unknown) => {
  const digest = typeof e === "object" && e !== null && "digest" in e ? String((e as { digest: unknown }).digest) : "";
  return /^(NEXT_|DYNAMIC_SERVER_USAGE|BAILOUT_TO_CLIENT_SIDE_RENDERING)/.test(digest);
};

/**
 * Tells the admins about an error on the server: the same error at the same place at most once an hour, and at most
 * ERROR_CAP_PER_HOUR messages an hour in all, so a broken page cannot flood the chat. Never throws.
 */
export async function reportError(e: unknown, where: string, now = new Date(), send: Send = deliver): Promise<boolean> {
  try {
    if (controlFlow(e)) return false;
    const msg = (e instanceof Error ? e.message : String(e)).split("\n")[0].slice(0, 300);
    const key = `${where}|${msg}`;
    const last = seen.get(key);
    if (last !== undefined && now.getTime() - last < ERROR_REPEAT_MS) return false;
    if (now.getTime() - window.start >= ERROR_REPEAT_MS) window = { start: now.getTime(), count: 0 };
    if (window.count >= ERROR_CAP_PER_HOUR) return false;
    window.count++;
    seen.set(key, now.getTime());
    if (seen.size > 500) seen.delete(seen.keys().next().value!);
    const name = e instanceof Error && e.name !== "Error" ? `${e.name}: ` : "";
    return (await toAdmins((t) => t(`🛑 <b>Сайтад алдаа гарлаа</b>\n<code>${esc(where.slice(0, 200))}</code>\n${esc(name + msg)}\nRailway-ийн log-оос дэлгэрэнгүйг харна уу.`, `🛑 <b>Error on the site</b>\n<code>${esc(where.slice(0, 200))}</code>\n${esc(name + msg)}\nSee the Railway logs for details.`), send)) > 0;
  } catch {
    return false;
  }
}

// ── health ─────────────────────────────────────────────────────────────────────────────────────────────────────────

/** The scheduler beats every minute; this long without a beat means it has stopped. */
export const BEAT_MAX_MS = 5 * 60_000;

export const beat = (now: Date) => putState("scheduler_beat", now.toISOString(), now);

export type Health = { ok: boolean; db: boolean; scheduler?: { ok: boolean; ageSec: number | null }; feed?: Mode };

/** What /api/health answers: the database answers, and (where a scheduler runs) it has beaten recently. */
export async function health(now: Date, opts: { scheduler: boolean }): Promise<Health> {
  try {
    await db.execute(sql`SELECT 1`);
  } catch {
    return { ok: false, db: false };
  }
  const feed: Mode = marketOpen(now) ? await feedMode(now).catch(() => "down" as const) : "closed";
  if (!opts.scheduler) return { ok: true, db: true, feed };
  const last = await getState("scheduler_beat");
  const ageMs = last ? now.getTime() - new Date(last).getTime() : null;
  const ok = ageMs !== null && ageMs <= BEAT_MAX_MS;
  return { ok, db: true, scheduler: { ok, ageSec: ageMs === null ? null : Math.round(ageMs / 1000) }, feed };
}
