import "./i18n.server";
import { and, asc, desc, gte, inArray } from "drizzle-orm";
import { db, schema } from "./db";
import { deliver, esc, siteUrl } from "./telegram";
import { finalCandles, loadCandles, SYMBOL } from "./ingest/prices";
import { SESSION_IDS } from "./setup/sessionRules";
import { signalOutcome, type Outcome } from "./signalOutcome";
import { prefsOf } from "./prefsDb";
import { viewer, type Viewer } from "./viewer";
import { plain, pushUserIds, sendPush, type PushMessage } from "./push";
import { ubDateKey } from "./time";
import { claim } from "./watch";

/**
 * The forward record month by month (Ulaanbaatar months), shown on the home page and sent on the 1st of each month.
 * A losing month is shown and sent like any other: the record is only worth something if nothing is left out.
 */
export type MonthTotals = { month: string; signals: number; wins: number; losses: number; open: number; totalR: number };
const M15 = 15 * 6e4;

export function monthlyTotals(rows: readonly { createdAt: Date; outcome: Outcome; unsent?: boolean }[]): MonthTotals[] {
  const by = new Map<string, MonthTotals>();
  for (const r of rows) {
    if (r.unsent) continue;
    const month = ubDateKey(r.createdAt).slice(0, 7);
    const m = by.get(month) ?? { month, signals: 0, wins: 0, losses: 0, open: 0, totalR: 0 };
    m.signals++;
    if (r.outcome.kind === "OPEN") m.open++;
    else {
      const rr = r.outcome.r ?? 0;
      m.totalR += rr;
      if (rr > 0) m.wins++;
      else if (rr < 0) m.losses++;
    }
    by.set(month, m);
  }
  return [...by.values()].sort((a, b) => b.month.localeCompare(a.month));
}

/** "2026-11" for any moment in December 2026, Ulaanbaatar time. */
export function prevMonthKey(now: Date): string {
  const [y, m] = ubDateKey(now).slice(0, 7).split("-").map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
}

const rText = (r: number) => `${r > 0 ? "+" : r < 0 ? "−" : ""}${Math.abs(r).toFixed(2)}R`;

/** "11-р сар" / "November 2026". */
export function monthName(month: string, v: Pick<Viewer, "t" | "locale">): string {
  const [y, m] = month.split("-").map(Number);
  return v.t(`${y} оны ${m}-р сар`, new Date(Date.UTC(y, m - 1, 15)).toLocaleString(v.locale === "mn" ? "en-US" : v.locale, { month: "long", year: "numeric", timeZone: "UTC" }));
}

function monthlyParts(m: MonthTotals, v: Viewer) {
  const { t } = v;
  return {
    title: t(`📅 <b>Сарын тайлан · ${monthName(m.month, v)}</b>`, `📅 <b>Monthly report · ${monthName(m.month, v)}</b>`),
    line: t(`${m.signals} дохио · ашигтай ${m.wins} · алдагдалтай ${m.losses}${m.open ? ` · нээлттэй ${m.open}` : ""} · нийт <b>${rText(m.totalR)}</b>`,
      `${m.signals} signals · won ${m.wins} · lost ${m.losses}${m.open ? ` · open ${m.open}` : ""} · total <b>${rText(m.totalR)}</b>`),
    verdict: m.totalR < 0
      ? t("Энэ сар алдагдалтай гарлаа. Алдагдалтай сарыг ч нуулгүй тайлагнадаг: систем урт хугацаанд дүгнэгдэнэ.", "This month lost. Losing months are reported like any other: the system is judged over the long run.")
      : m.totalR > 0 ? t("Энэ сар ашигтай гарлаа.", "This month was profitable.") : t("Энэ сар тэнцүү гарлаа.", "This month ended flat."),
    note: t("R = нэг арилжаанд эрсдэлд оруулсан хэмжээ. Spread, шимтгэл ороогүй. Өнгөрсөн үр дүн ирээдүйн ашгийг баталгаажуулахгүй.", "R = the amount risked on one trade. Spread and fees not included. Past results do not guarantee future profit."),
  };
}

export function monthlyText(m: MonthTotals, v: Viewer, base: string | null = siteUrl()): string {
  const p = monthlyParts(m, v);
  const link = base ? `<a href="${esc(`${base}/#monthly`)}">${esc(v.t("Сар бүрийн бүртгэл", "Every month on the site"))}</a>` : "";
  return [p.title, "", p.line, p.verdict, "", p.note, ...(link ? ["", link] : [])].join("\n");
}

export function monthlyPush(m: MonthTotals, v: Viewer): PushMessage {
  const p = monthlyParts(m, v);
  return { title: plain(p.title), body: `${plain(p.line)}\n${p.verdict}`, url: "/#monthly", tag: "monthly" };
}

/** Every sent signal of the rules traded today, judged on the stored candles, oldest first. */
export async function judgedSignals(now: Date) {
  const all = await db.select().from(schema.signals).where(and(gte(schema.signals.sentTo, 0), inArray(schema.signals.setupId, [...SESSION_IDS]))).orderBy(asc(schema.signals.createdAt));
  if (!all.length) return [];
  const bars = finalCandles(await loadCandles(SYMBOL, "15min", Math.min(40_000, Math.ceil((now.getTime() - all[0].createdAt.getTime()) / M15) + 8)), "15min", now);
  return all.map((s) => ({ createdAt: s.createdAt, outcome: signalOutcome(s, bars, now) }));
}

/**
 * The 1st of each month from 09:00 Ulaanbaatar: last month's results, once, to everyone with Telegram linked who has not
 * paused signals (paid or not: the record is public anyway), and as a push to those without Telegram.
 */
export async function sendMonthlyReport(now: Date, send: (chat: string, html: string) => Promise<boolean> = deliver, push: (userId: string, msg: PushMessage) => Promise<number> = sendPush): Promise<number> {
  const day = ubDateKey(now);
  if (!day.endsWith("-01") || now.getTime() - new Date(`${day}T01:00:00Z`).getTime() < 0) return 0; // 01:00 UTC = 09:00 UB
  const month = prevMonthKey(now);
  const m = monthlyTotals(await judgedSignals(now)).find((x) => x.month === month);
  if (!m) return 0;
  if (!(await claim(`monthly:${month}`, now.toISOString(), now))) return 0;
  const users = await db.select().from(schema.users).orderBy(desc(schema.users.createdAt));
  const pushers = await pushUserIds();
  const chats = new Set<string>();
  let sent = 0;
  for (const u of users) {
    if (u.signalsPaused) continue;
    const v = viewer(prefsOf(u));
    if (u.telegramChatId) {
      if (chats.has(u.telegramChatId)) continue;
      chats.add(u.telegramChatId);
      if (await send(u.telegramChatId, monthlyText(m, v)).catch(() => false)) sent++;
    } else if (pushers.has(u.id) && (await push(u.id, monthlyPush(m, v)).catch(() => 0)) > 0) sent++;
  }
  return sent;
}

let memo: { at: number; months: MonthTotals[] } | null = null;
export const forgetMonthly = () => { memo = null; };
/**
 * The month-by-month record for the public page: signals at least `delayMs` old (plan holders get the newest live),
 * kept for ten minutes since closed signals do not change and the page is drawn on every visit.
 */
export async function publicMonthly(now: Date, delayMs: number): Promise<MonthTotals[]> {
  if (memo && now.getTime() - memo.at < 10 * 6e4) return memo.months;
  const cut = now.getTime() - delayMs;
  const months = monthlyTotals((await judgedSignals(now)).filter((s) => s.createdAt.getTime() <= cut));
  memo = { at: now.getTime(), months };
  return months;
}
