import "./i18n.server";
import { and, asc, desc, eq, gt, gte, inArray, isNotNull, isNull, lte, lt } from "drizzle-orm";
import { db, schema } from "./db";
import { hasAccess } from "./access";
import { ENTRY_FRESH_MS, getSetupsCached, type AnySetup, type Setup, type SetupsView } from "./setup/build";
import { EXP_SIZE, isExpId } from "./setup/expRules";
import { asSent, methodLiveStats, methodOf, methodStatuses, offOf, reasonOf, recordLine, underCap, wantsMethod, wantsNotice, type LiveStats, type MethodStatus } from "./methods";
import { lotSize, type LotResult } from "./lot";
import { deliver, deliverPhoto, esc, setupLink, siteUrl, telegramConfigured, telegramTiming } from "./telegram";
import { finalCandles, loadCandles, SYMBOL } from "./ingest/prices";
import { signalOutcome, type Outcome } from "./signalOutcome";
import { emitRenewalReminders } from "./renewal";
import { tradeChartPng } from "./tradeChart";
import type { Signal, User } from "./db/schema";
import type { Candle } from "./analysis/indicators";
import { wantsSignal } from "./account";
import { prefsOf } from "./prefsDb";
import { eventTitle } from "./data/calendarProvider";
import type { T } from "./i18n";
import { MN_VIEWER, viewer, type Viewer } from "./viewer";
import { ORDER_SLIP_R } from "./bot/live";
import { plain, pushUserIds, sendPush, type PushMessage } from "./push";

const px = (v: number) => v.toFixed(2);
const usd = (v: number) => `$${v.toFixed(2)}`;
/**
 * A signal older than this when first seen (the job was down, or a run was missed) is recorded but not sent. The same
 * limit the robot gets (ENTRY_FRESH_MS in lib/setup/build): Telegram and the robot never disagree on what is fresh.
 */
const STALE_MS = ENTRY_FRESH_MS;
/**
 * sentTo of a signal that was recorded but never went out (too late, or only seen after it had already ended). Such
 * a signal is kept so the record is complete, but it is left out of the history, the totals, the weekly report and
 * the result messages: nobody could have acted on it.
 */
export const NOT_SENT = -1;
const SEND_GAP_MS = 40; // about 25 messages a second, under Telegram's 30 a second
export const NEWS_LEAD_MS = 30 * 6e4; // the heads-up goes out up to 30 minutes before a HIGH-impact release
export const LOT_OZ = 1; // 0.01 lot of XAUUSD is 1 oz, so $1 of price is $1 of profit or loss

/** A setup's name as members see it: a paper method's carries 🧪, a promoted one ✅. */
const labelOf = (s: { id?: string; name: string }, status?: MethodStatus) => (s.id && isExpId(s.id) ? `${status === "promoted" ? "✅" : "🧪"} ${s.name}` : s.name);

const notAdvice = (t: T) => `<i>${esc(t("Статистик, санхүүгийн зөвлөгөө биш.", "Statistics, not financial advice."))}</i>`;

/** XAUUSD pips as most brokers count them ($0.10); the site itself speaks in dollars. */
const pips = (d: number) => Math.round(d * 10);
const money = (v: number) => `$${v.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;

/** What one member's message adds: the method's status and live record, their lot, whether their robot takes it. */
export type SignalExtras = { status?: MethodStatus; record?: LiveStats | null; sizing?: Sizing | null; robot?: boolean };

/** The tier line: what kind of signal it is and what the robot does with it. */
export function tierLine(id: string, status: MethodStatus | undefined, v: Viewer = MN_VIEWER): string {
  const { t } = v;
  if (!isExpId(id)) return t("✅ Баталгаатай арга · робот автоматаар орно", "✅ Proven method · the robot trades it");
  if (status === "promoted") return t(`✅ Баталгаажсан (бодит үр дүнгээр) · робот зөвхөн /strategies-д асаасан бол ×${EXP_SIZE}-аар орно`, `✅ Proven live · the robot trades it only if you turned it on in /strategies, at ×${EXP_SIZE}`);
  return t("🧪 Туршилтын · цаасан туршилт · робот автоматаар орохгүй", "🧪 Paper · a paper test · the robot does not trade it by default");
}

/**
 * The Telegram message (HTML parse mode) for a setup that has just become active: side and method, the tier, why, the
 * three prices with their distance and R:R, the member's lot when their robot's balance and risk are known, until when
 * it is worth taking, and the method's live record. `candleAt` is when the bar that triggered it closed; `base` is the
 * site's address for the Signals link.
 */
export function signalText(s: AnySetup, candleAt: Date | null, now: Date, v: Viewer = MN_VIEWER, base: string | null = siteUrl(), x: SignalExtras = {}): string {
  const { t } = v;
  const entry = s.entry!, stop = s.stop!, target = s.target!;
  const dStop = Math.abs(entry - stop), dTarget = Math.abs(target - entry);
  const rr = dStop > 0 ? dTarget / dStop : null;
  const h = s.history;
  const lag = candleAt ? Math.max(0, Math.round((now.getTime() - candleAt.getTime()) / 6e4)) : null;
  const buy = s.side === "BUY";
  const limit = entry + (buy ? 1 : -1) * ORDER_SLIP_R * dStop;
  const validTo = candleAt ? new Date(candleAt.getTime() + ENTRY_FRESH_MS) : null;
  const side = buy ? t("🟢 <b>BUY · АВАХ</b>", "🟢 <b>BUY</b>") : t("🔴 <b>SELL · ЗАРАХ</b>", "🔴 <b>SELL</b>");
  const avg = h.avgR === null ? "" : `${h.avgR > 0 ? "+" : ""}${h.avgR.toFixed(2)}R`;
  const size = s.size ?? 1;
  const sizeNote = size === 1 ? "" : isExpId(s.id) ? t(` · хэмжээ ×${size}`, ` · size ×${size}`) : size > 1 ? t(` · тренд хүчтэй: ×${size}`, ` · strong trend: ×${size}`) : t(` · тренд сул: ×${size}`, ` · weak trend: ×${size}`);
  const lot = x.sizing ? lotFor(x.sizing, dStop, dTarget, size) : null;
  const reason = reasonOf(s.id, s.side ?? "", v);
  const link = setupLink(t, base);
  return [
    `${side} XAUUSD · <b>${esc(labelOf(s, x.status))}</b>`,
    esc(tierLine(s.id, x.status, v)),
    ...(isExpId(s.id) && x.robot ? [esc(t(`🤖 Та энэ аргыг роботдоо асаасан: робот ×${EXP_SIZE} хэмжээгээр орно`, `🤖 You turned this method on for your robot: it trades it at ×${EXP_SIZE}`))] : []),
    ...(reason ? [`💡 ${esc(reason)}`] : []),
    "",
    t(`Орох: <b>${px(entry)}</b> орчим`, `Entry: around <b>${px(entry)}</b>`),
    `Stop: <b>${px(stop)}</b> (${usd(dStop)} · ${pips(dStop)} pip)`,
    `Target: <b>${px(target)}</b> (${usd(dTarget)} · ${pips(dTarget)} pip)${rr === null ? "" : ` · R:R 1:${rr.toFixed(1)}`}`,
    lot
      ? t(`Lot: <b>${lot.lots.toFixed(2)}</b> · таны ${money(x.sizing!.balance)} дансанд эрсдэл ${usd(lot.risk)} (${lot.riskPct}%)${sizeNote}`, `Lot: <b>${lot.lots.toFixed(2)}</b> · risk ${usd(lot.risk)} (${lot.riskPct}%) of your ${money(x.sizing!.balance)} account${sizeNote}`)
      : t(`0.01 lot: эрсдэл ${usd(dStop * LOT_OZ)}, ашиг ${usd(dTarget * LOT_OZ)}${sizeNote}`, `0.01 lot: risk ${usd(dStop * LOT_OZ)}, reward ${usd(dTarget * LOT_OZ)}${sizeNote}`),
    // The robot's own entry limits (TakeOrder): the same for a manual trader, so a late reader knows when to skip it.
    validTo
      ? t(`⏳ ${v.time(validTo)} (${esc(v.zone)}) хүртэл хүчинтэй. Дараа нь, эсвэл үнэ <b>${px(limit)}</b>-аас ${buy ? "дээш" : "доош"} гарсан бол хөөж орохгүй (${ORDER_SLIP_R}R).`, `⏳ Valid until ${v.time(validTo)} (${esc(v.zone)}). After that, or once price is ${buy ? "above" : "below"} <b>${px(limit)}</b>, do not chase it (${ORDER_SLIP_R}R).`)
      : t(`⏳ Үнэ <b>${px(limit)}</b>-аас ${buy ? "дээш" : "доош"} гарсан бол хөөж орохгүй (${ORDER_SLIP_R}R).`, `⏳ Once price is ${buy ? "above" : "below"} <b>${px(limit)}</b>, do not chase it (${ORDER_SLIP_R}R).`),
    candleAt === null || lag === null
      ? t("Орохын өмнө MT5 дээрх одоогийн үнээ шалгаарай.", "Check the current price on MT5 before entering.")
      : t(`🕒 ${v.time(candleAt)} (${esc(v.zone)}) лаа, ${lag} минутын өмнө. MT5 дээрх үнээ шалгаарай.`, `🕒 ${v.time(candleAt)} (${esc(v.zone)}) candle, ${lag} minutes ago. Check the price on MT5.`),
    "",
    ...(x.record ? [`📊 ${esc(recordLine(x.record, v))}`] : []),
    h.winPct === null
      ? t(`Backtest: дата хангалтгүй (${h.n} арилжаа)`, `Backtest: not enough data (${h.n} trades)`)
      : t(`Backtest: ${h.n} арилжаа, ${h.winPct}% ашигтай, дундаж ${avg}`, `Backtest: ${h.n} trades, ${h.winPct}% profitable, average ${avg}`),
    ...(link ? [link] : []),
    notAdvice(t),
  ].filter((line, i, all) => line !== "" || (i > 0 && all[i - 1] !== "")).join("\n");
}

/** A member's saved sizing, from their robot: the account balance it last reported and its risk setting. */
export type Sizing = { balance: number; mode: "PCT" | "USD" | "LOTS"; value: number; lots: number };
/** The lot for this signal under the member's sizing, times the signal's size factor (lib/lot). Null when it cannot be told. */
export function lotFor(z: Sizing, stop: number, target: number, size = 1): LotResult | null {
  if (z.mode === "LOTS") {
    const lots = Math.max(0.01, Math.floor(z.lots * size * 100 + 1e-9) / 100), risk = Math.round(lots * 100 * stop * 100) / 100;
    return { lots, risk, riskPct: Math.round((risk / z.balance) * 10000) / 100, reward: Math.round(lots * 100 * target * 100) / 100, belowMin: false };
  }
  const pct = z.mode === "PCT" ? z.value : (z.value / z.balance) * 100;
  return lotSize({ balance: z.balance, riskPct: pct * size, stop, target });
}

/** Each member's sizing from their robot (the first account that reported a balance). */
export async function sizings(): Promise<Map<string, Sizing & { running: boolean }>> {
  const out = new Map<string, Sizing & { running: boolean }>();
  for (const r of await db.select().from(schema.botLive)) {
    const balance = (r.status as { account?: { balance?: number } } | null)?.account?.balance;
    const c = r.config as { gate?: { riskMode?: string; riskValue?: number }; rule?: { lots?: number } };
    if (out.has(r.userId) || !(typeof balance === "number" && balance > 0)) continue;
    const mode = c.gate?.riskMode === "PCT" || c.gate?.riskMode === "USD" ? c.gate.riskMode : "LOTS";
    out.set(r.userId, { balance, mode, value: c.gate?.riskValue ?? 0, lots: c.rule?.lots ?? 0.01, running: r.state === "RUNNING" });
  }
  return out;
}

type Send = (chatId: string, text: string) => Promise<boolean>;
type Push = (userId: string, msg: PushMessage) => Promise<number>;

/** The short notification for a new signal: the side and setup, then the three prices. */
export function signalPush(s: Pick<Setup, "side" | "name" | "entry" | "stop" | "target"> & { id?: string }, v: Viewer = MN_VIEWER, status?: MethodStatus): PushMessage {
  const { t } = v;
  const paper = s.id && isExpId(s.id) && status !== "promoted" ? t(" · цаасан туршилт", " · paper test") : "";
  return {
    title: `${s.side === "BUY" ? "🟢 BUY" : "🔴 SELL"} XAUUSD · ${labelOf(s, status)}`,
    body: t(`Орох ${px(s.entry!)} орчим · Stop ${px(s.stop!)} · Target ${px(s.target!)}${paper}`, `Entry around ${px(s.entry!)} · Stop ${px(s.stop!)} · Target ${px(s.target!)}${paper}`),
    url: "/setup",
    tag: "signal",
  };
}

/** Users with a device subscribed to push, for a broadcast. */
const pushUsers = async () => {
  const ids = await pushUserIds();
  if (!ids.size) return [];
  return (await db.select().from(schema.users).orderBy(asc(schema.users.createdAt))).filter((u) => ids.has(u.id));
};

/** The signals that went out the same UTC day as `at` (any time), but `exceptId`: what the daily cap counts. */
const sameDaySignals = (at: Date, exceptId?: string) => {
  const from = new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate()));
  return db.select({ id: schema.signals.id, setupId: schema.signals.setupId, createdAt: schema.signals.createdAt }).from(schema.signals)
    .where(and(gte(schema.signals.sentTo, 0), gte(schema.signals.createdAt, from), lt(schema.signals.createdAt, new Date(from.getTime() + 864e5))))
    .then((rows) => rows.filter((r) => r.id !== exceptId));
};

/** Linked users, oldest account first, so a shared chat is always answered for the same account. */
const linkedUsers = () => db.select().from(schema.users).where(isNotNull(schema.users.telegramChatId)).orderBy(asc(schema.users.createdAt));

/**
 * Looks at the setups, records each newly active one once, and sends it to every user who has
 * linked Telegram, still has access and wants it. Returns how many new signals there were.
 * When Telegram failed for every recipient, the record is dropped so the next 5-minute run tries again.
 */
export async function emitSignals(now: Date, opts: { view?: SetupsView; viewFor?: (v: Viewer) => Promise<SetupsView>; send?: Send; push?: Push } = {}): Promise<number> {
  const view = opts.view ?? (await getSetupsCached(now));
  const send = opts.send ?? deliver;
  const push = opts.push ?? sendPush;
  // The same reading in another language or on another clock, built once per kind of reader.
  const viewFor = opts.viewFor ?? (opts.view ? null : (v: Viewer) => getSetupsCached(now, v));
  const readings = new Map<string, Promise<SetupsView>>([[`${MN_VIEWER.locale}|${MN_VIEWER.timeZone}`, Promise.resolve(view)]]);
  const reading = (v: Viewer): Promise<SetupsView> => {
    const key = `${v.locale}|${v.timeZone}`;
    if (!readings.has(key)) readings.set(key, viewFor ? viewFor(v).catch(() => view) : Promise.resolve(view));
    return readings.get(key)!;
  };
  let created = 0;
  const today = now.toISOString().slice(0, 10);
  const st = await methodStatuses();
  const off = offOf(st);
  // The core rules, then the paper methods that are sending; each member gets what wantsNotice allows, under the daily cap.
  const all: AnySetup[] = [...view.setups, ...(view.exp ?? []).filter((x) => !off.has(x.id))];
  let records: Promise<Record<string, LiveStats> | null> | null = null, sizes: Promise<Map<string, Sizing>> | null = null;
  const mine = (r: SetupsView, id: string) => [...r.setups, ...(r.exp ?? [])].find((x) => x.id === id && x.status === "ACTIVE");
  for (const s of all) {
    if (!s.side || s.entry === null || s.stop === null || s.target === null) continue;
    // A live setup is a signal. So is a reading of today that already went active and ended (a missed run can take
    // it from WATCH straight to closed): it is recorded, marked not sent, so it never just vanishes.
    const live = s.status === "ACTIVE";
    if (!live && !(s.at && s.at.toISOString().slice(0, 10) === today)) continue;
    const at = s.at ?? view.lastCandleAt ?? now; // when the bar that made it active closed (for the message)
    const bar = s.at ?? now; // keyed by the bar, so two runners reading the same bar agree
    // each core rule: once per UTC day; an experimental method can signal again after its trade closed, so per bar
    const key = isExpId(s.id) ? `${s.id}:${bar.toISOString().slice(0, 16)}` : `${s.id}:${bar.toISOString().slice(0, 10)}`;
    const late = !live || now.getTime() - at.getTime() > STALE_MS;
    const createdAt = late ? at : now;
    const [row] = await db.insert(schema.signals).values({ key, setupId: s.id, name: labelOf(s, st[methodOf(s.id)!]), side: s.side, entry: s.entry, stop: s.stop, target: s.target, createdAt, sentTo: late ? NOT_SENT : 0 }).onConflictDoNothing({ target: schema.signals.key }).returning({ id: schema.signals.id });
    if (!row) continue;
    created++;
    if (late) {
      console.warn(`[signals] ${s.id} went active at ${at.toISOString()}${live ? ", too long ago to send" : " and had already ended"}: recorded, not sent`);
      continue;
    }
    const chats = new Set<string>();
    // The picture is drawn once per kind of reader, like the reading itself.
    const pictures = new Map<string, Promise<Buffer | null>>();
    const picture = (theirs: AnySetup, v: Viewer) => {
      const key = `${v.locale}|${v.timeZone}`;
      if (!pictures.has(key)) pictures.set(key, reading(v).then((r) => signalPicture(theirs, r.candles, at, v)));
      return pictures.get(key)!;
    };
    let sentTo = 0, failed = 0;
    const m = methodOf(s.id)!, status = st[m];
    const earlier = await sameDaySignals(createdAt, row.id);
    const gets = (u: User) => hasAccess(u, now) && wantsSignal(u, s.id) && wantsNotice(u, s.id, st) && underCap(u, { setupId: s.id, createdAt }, earlier, st);
    records ??= methodLiveStats(now).catch((e) => { console.warn(`[signals] live record unavailable: ${e instanceof Error ? e.message : e}`); return null; });
    sizes ??= sizings().catch(() => new Map());
    const [rec, sz] = await Promise.all([records, sizes]);
    for (const u of await linkedUsers()) {
      const chat = u.telegramChatId!;
      if (chats.has(chat) || !gets(u)) continue;
      chats.add(chat);
      const v = viewer(prefsOf(u));
      const theirs = mine(await reading(v), s.id) ?? s;
      try {
        // With no test sender: the picture first (the setup and the expected move), then the full message.
        if (!opts.send) await deliverPhoto(chat, await picture(theirs, v), signalCaption(theirs, v, status)).catch(() => false);
        if (await send(chat, signalText(theirs, at, now, v, siteUrl(), { status, record: rec?.[m] ?? null, sizing: sz.get(u.id) ?? null, robot: wantsMethod(u, s.id, off) }))) sentTo++;
      } catch (e) {
        failed++;
        console.warn(`[signals] could not send to one chat: ${e instanceof Error ? e.message : e}`);
      }
      await telegramTiming.sleep(SEND_GAP_MS);
    }
    for (const u of await pushUsers()) {
      if (!gets(u)) continue;
      const v = viewer(prefsOf(u));
      const theirs = mine(await reading(v), s.id) ?? s;
      try { if ((await push(u.id, signalPush(theirs, v, status))) > 0) sentTo++; } catch (e) { console.warn(`[signals] push failed: ${e instanceof Error ? e.message : e}`); }
    }
    if (failed > 0 && sentTo === 0) {
      await db.delete(schema.signals).where(eq(schema.signals.id, row.id));
      created--;
      continue;
    }
    await db.update(schema.signals).set({ sentTo }).where(eq(schema.signals.id, row.id));
  }
  return created;
}

type NewsItem = { time: Date; title: string; type: string };

/** The "news soon" heads-up (HTML) for one or more HIGH-impact releases due shortly. */
export function newsText(events: NewsItem[], now: Date, v: Viewer = MN_VIEWER): string {
  const { t } = v;
  const mins = Math.max(1, Math.round((events[0].time.getTime() - now.getTime()) / 6e4));
  return [
    t(`⚠️ <b>${mins} минутын дараа чухал мэдээ</b>`, `⚠️ <b>Important release in ${mins} minutes</b>`),
    ...events.map((e) => `${v.time(e.time)} (${esc(v.zone)}) · ${esc(eventTitle(e, t))}`),
    "",
    esc(t("Мэдээний өмнөх 30, дараах 60 минутад setup шинээр ордоггүй. Үнэ огцом хөдөлж, spread тэлж магадгүй.", "Setups do not enter from 30 minutes before to 60 minutes after a release. Price can jump and spreads can widen.")),
    notAdvice(t),
  ].join("\n");
}

/**
 * Sends the heads-up once per release to users who opted in (and have not paused signals), up to
 * NEWS_LEAD_MS before it. Releases at the same moment go in one message. Returns how many releases were announced.
 */
export async function emitNewsAlerts(now: Date, opts: { send?: Send; push?: Push } = {}): Promise<number> {
  const subscribers = await pushUsers();
  if (!opts.send && !telegramConfigured() && subscribers.length === 0) return 0;
  const send = opts.send ?? deliver;
  const push = opts.push ?? sendPush;
  const e = schema.economicEvents;
  // claiming by update makes a second runner find nothing to send
  const claimed = await db.update(e).set({ alertedAt: now })
    .where(and(eq(e.impact, "HIGH"), isNull(e.alertedAt), gt(e.time, now), lte(e.time, new Date(now.getTime() + NEWS_LEAD_MS))))
    .returning({ id: e.id, time: e.time, title: e.title, type: e.type });
  if (!claimed.length) return 0;
  claimed.sort((a, b) => a.time.getTime() - b.time.getTime());
  const chats = new Set<string>();
  let sent = 0, failed = 0;
  for (const u of await linkedUsers()) {
    const chat = u.telegramChatId!;
    if (chats.has(chat) || !u.signalsNews || u.signalsPaused || !hasAccess(u, now)) continue;
    chats.add(chat);
    try {
      if (await send(chat, newsText(claimed, now, viewer(prefsOf(u))))) sent++;
    } catch (err) {
      failed++;
      console.warn(`[news] could not send to one chat: ${err instanceof Error ? err.message : err}`);
    }
    await telegramTiming.sleep(SEND_GAP_MS);
  }
  for (const u of subscribers) {
    if (!u.signalsNews || u.signalsPaused || !hasAccess(u, now)) continue;
    const [head, ...lines] = newsText(claimed, now, viewer(prefsOf(u))).split("\n");
    const events = lines.slice(0, claimed.length).map(plain);
    try { if ((await push(u.id, { title: plain(head).replace(/^⚠️\s*/, "⚠️ "), body: events.join("\n"), url: "/news", tag: "news" })) > 0) sent++; } catch (err) { console.warn(`[news] push failed: ${err instanceof Error ? err.message : err}`); }
  }
  if (failed > 0 && sent === 0) {
    await db.update(e).set({ alertedAt: null }).where(inArray(e.id, claimed.map((c) => c.id))); // Telegram was down: try again next run
    return 0;
  }
  return claimed.length;
}

const RESULT_LOOKBACK_MS = 3 * 864e5; // results are announced for signals up to three days old

/** The result message: what happened, in R and in dollars on 0.01 lot, with a link to the signal history. */
export function resultText(s: Pick<Signal, "side" | "name" | "entry" | "stop" | "target">, o: Outcome, v: Viewer = MN_VIEWER, base: string | null = siteUrl(), record: LiveStats | null = null): string {
  const { t } = v;
  const r = o.r ?? 0;
  const money = r * Math.abs(s.entry - s.stop) * LOT_OZ;
  const head = o.kind === "WIN" ? t("✅ <b>TP хүрлээ</b>", "✅ <b>Target hit</b>") : o.kind === "LOSS" ? t("❌ <b>SL хүрлээ</b>", "❌ <b>Stop hit</b>") : t("⏱ <b>Цагаар хаагдлаа</b>", "⏱ <b>Closed on time</b>");
  const exit = o.kind === "WIN" ? s.target : o.kind === "LOSS" ? s.stop : null;
  const link = base ? `<a href="${esc(`${base}/bot/history`)}">${esc(t("Дохионы түүхийг харах", "See the signal history"))}</a>` : "";
  return [
    `${head} · ${s.side} XAUUSD`,
    `<b>${esc(s.name)}</b>`,
    "",
    t(`Үр дүн: <b>${r > 0 ? "+" : ""}${r.toFixed(2)}R</b> (0.01 lot: ${money >= 0 ? "+" : "−"}${usd(Math.abs(money))})`, `Result: <b>${r > 0 ? "+" : ""}${r.toFixed(2)}R</b> (0.01 lot: ${money >= 0 ? "+" : "−"}${usd(Math.abs(money))})`),
    t(`Орсон ${px(s.entry)}${exit !== null ? ` → гарсан ${px(exit)}` : ""}${o.at ? ` · ${v.time(o.at)} (${esc(v.zone)})` : ""}`, `Entry ${px(s.entry)}${exit !== null ? ` → exit ${px(exit)}` : ""}${o.at ? ` · ${v.time(o.at)} (${esc(v.zone)})` : ""}`),
    ...(record ? [`📊 ${esc(recordLine(record, v))}`] : []),
    ...(link ? ["", link] : []),
  ].join("\n");
}

/**
 * Announces how each recent signal ended (target, stop or time exit) once, with a picture of the trade,
 * to the same people who got the signal. A result Telegram could not deliver to anyone is tried again next run.
 */
export async function emitResults(now: Date, opts: { send?: (chat: string, png: Buffer | null, caption: string) => Promise<boolean>; bars?: Candle[] } = {}): Promise<number> {
  // Not for a signal that was never sent (NOT_SENT): a result for a signal nobody received tells them nothing.
  const pending = await db.select().from(schema.signals).where(and(isNull(schema.signals.resultSentAt), gte(schema.signals.sentTo, 0), gt(schema.signals.createdAt, new Date(now.getTime() - RESULT_LOOKBACK_MS)))).orderBy(asc(schema.signals.createdAt));
  if (pending.length === 0) return 0;
  const bars = opts.bars ?? (await loadCandles(SYMBOL, "15min", Math.ceil(RESULT_LOOKBACK_MS / (15 * 6e4)) + 200));
  const send = opts.send ?? deliverPhoto;
  let done = 0;
  // Judged on final bars only: the one still forming may yet touch the other side (see finalCandles).
  const closed = finalCandles(bars, "15min", now);
  // A method stopped since still owes its results to the people who got its signals.
  const st = asSent(await methodStatuses());
  let records: Promise<Record<string, LiveStats> | null> | null = null;
  for (const s of pending) {
    const o = signalOutcome(s, closed, now);
    if (o.kind === "OPEN") continue;
    // Claim it first, so two runners never both announce it.
    const [claimed] = await db.update(schema.signals).set({ resultSentAt: now }).where(and(eq(schema.signals.id, s.id), isNull(schema.signals.resultSentAt))).returning({ id: schema.signals.id });
    if (!claimed) continue;
    const exitPrice = o.kind === "WIN" ? s.target : o.kind === "LOSS" ? s.stop : bars.filter((b) => o.at && b.time.getTime() < o.at.getTime()).at(-1)?.close ?? s.entry;
    const pictures = new Map<string, Promise<Buffer | null>>();
    const picture = (v: Viewer) => {
      const key = `${v.locale}|${v.timeZone}`;
      if (!pictures.has(key)) {
        const { t } = v;
        const r = o.r ?? 0;
        pictures.set(key, tradeChartPng({
          bars, side: s.side === "SELL" ? "SELL" : "BUY", entry: s.entry, stop: s.stop, target: s.target, openedAt: s.createdAt,
          exit: o.at ? { at: o.at, price: exitPrice, kind: o.kind as "WIN" | "LOSS" | "TIME" } : null,
          title: `${o.kind === "WIN" ? t("TP хүрлээ", "Target hit") : o.kind === "LOSS" ? t("SL хүрлээ", "Stop hit") : t("Цагаар хаагдлаа", "Closed on time")} · ${s.side} XAUUSD`,
          subtitle: `${s.name} · ${t("орсон", "entry")} ${px(s.entry)} · stop ${px(s.stop)} · target ${px(s.target)}`,
          badge: { text: `${r > 0 ? "+" : ""}${r.toFixed(2)}R`, kind: o.kind as "WIN" | "LOSS" | "TIME" },
          clock: v.time,
        }));
      }
      return pictures.get(key)!;
    };
    const chats = new Set<string>();
    let sentTo = 0, failed = 0;
    const earlier = await sameDaySignals(s.createdAt, s.id);
    records ??= methodLiveStats(now).catch(() => null);
    const m = methodOf(s.setupId), rec = m ? (await records)?.[m] ?? null : null;
    for (const u of await linkedUsers()) {
      const chat = u.telegramChatId!;
      if (chats.has(chat) || !hasAccess(u, now) || !wantsSignal(u, s.setupId) || !wantsNotice(u, s.setupId, st) || !underCap(u, s, earlier, st)) continue;
      chats.add(chat);
      const v = viewer(prefsOf(u));
      try { if (await send(chat, await picture(v), resultText(s, o, v, siteUrl(), rec))) sentTo++; } catch (e) { failed++; console.warn(`[results] could not send to one chat: ${e instanceof Error ? e.message : e}`); }
      await telegramTiming.sleep(SEND_GAP_MS);
    }
    if (failed > 0 && sentTo === 0) { await db.update(schema.signals).set({ resultSentAt: null }).where(eq(schema.signals.id, s.id)); continue; }
    done++;
  }
  return done;
}

/** The short line under a signal's picture; the full message follows it. */
export function signalCaption(s: Pick<Setup, "side" | "name"> & { id?: string }, v: Viewer = MN_VIEWER, status?: MethodStatus): string {
  const { t } = v;
  return `${s.side === "BUY" ? "🟢" : "🔴"} <b>${s.side} XAUUSD</b> · ${esc(labelOf(s, status))} · ${esc(t("шинэ дохио", "new signal"))}`;
}

/** A new signal drawn: recent candles, entry, stop and target zones, and an arrow to the target across the hours ahead. */
export function signalPicture(s: Pick<Setup, "side" | "name" | "entry" | "stop" | "target">, candles: Candle[], at: Date, v: Viewer = MN_VIEWER): Promise<Buffer | null> {
  const { t } = v;
  if (!s.side || s.entry === null || s.stop === null || s.target === null || candles.length === 0) return Promise.resolve(null);
  const rr = Math.abs(s.target - s.entry) / Math.abs(s.entry - s.stop);
  return tradeChartPng({
    bars: candles, side: s.side, entry: s.entry, stop: s.stop, target: s.target, openedAt: at, exit: null,
    title: `${s.side} XAUUSD · ${t("шинэ дохио", "new signal")}`,
    subtitle: `${s.name} · ${t("орох", "entry")} ${px(s.entry)} · stop ${px(s.stop)} · target ${px(s.target)} · R:R 1:${rr.toFixed(1)}`,
    badge: null, clock: v.time,
    forecast: { label: t(`Таамаг: ${px(s.target)}`, `Expected: ${px(s.target)}`), ahead: t("дараагийн цагууд", "hours ahead") },
  });
}

/** What runs after each 5-minute price update. One part failing does not stop the other. */
export async function runTelegramJobs(now: Date, pricesOk: boolean): Promise<{ signals: number; news: number; results?: number; renewals?: number }> {
  const out: { signals: number; news: number; results?: number; renewals?: number } = { signals: 0, news: 0 };
  if (pricesOk) {
    try { out.signals = await emitSignals(now); } catch (err) { console.error("[signals] failed", err); }
    try { out.results = await emitResults(now); } catch (err) { console.error("[results] failed", err); }
  }
  try { out.news = await emitNewsAlerts(now); } catch (err) { console.error("[news] alerts failed", err); }
  try { out.renewals = await emitRenewalReminders(now); } catch (err) { console.error("[renewal] reminders failed", err); }
  return out;
}

/** The latest signals, newest first; with `before`, only those recorded before it. Signals never sent are left out unless asked for. */
export async function listSignals(limit: number, before?: Date, o: { includeUnsent?: boolean; setupIds?: readonly string[] } = {}) {
  return db.select().from(schema.signals)
    .where(and(before ? lt(schema.signals.createdAt, before) : undefined, o.includeUnsent ? undefined : gte(schema.signals.sentTo, 0), o.setupIds ? inArray(schema.signals.setupId, [...o.setupIds]) : undefined))
    .orderBy(desc(schema.signals.createdAt)).limit(limit);
}
