import { sql, type SQL } from "drizzle-orm";
import { db } from "@/lib/db";
import { readyKey, readyText, sendSetupReady, type ReadySetup, type ReadyView } from "@/lib/setupReady";
import { rangeSetup, type AsianScores } from "@/lib/setup/setups";
import { SESSION_RULES } from "@/lib/setup/sessionRules";
import { telegramTiming } from "@/lib/telegram";
import { viewer, MN_VIEWER, type Viewer } from "@/lib/viewer";
import { resetDb } from "./helpers/db";
import { makeUser } from "./helpers/users";

const EN = viewer({ locale: "en", timeZone: "Asia/Ulaanbaatar" });
const [ASIAN, NY_OPEN] = SESSION_RULES;
const DAY = Date.UTC(2026, 11, 1); // Tuesday
const AFTER_ASIAN = new Date(DAY + 7 * 36e5 + 6e4); // 07:01 UTC, 15:01 Ulaanbaatar: the Asian range has just closed
const AFTER_NY = new Date(DAY + 13.5 * 36e5 + 6e4); // 13:31 UTC: the New York opening range has just closed

/** 15-minute bars from `fromH` to `toH` (UTC hours of the day), inside 3640.20–3665.80. */
const bars = (day: number, fromH: number, toH: number) =>
  Array.from({ length: Math.round((toH - fromH) * 4) }, (_, i) => {
    const k = i % 3;
    return { time: new Date(day + fromH * 36e5 + i * 9e5), open: 3650, high: k === 0 ? 3665.8 : 3655, low: k === 1 ? 3640.2 : 3645, close: 3650 };
  });
const read = (rule = ASIAN, scores: AsianScores, now = AFTER_ASIAN, v: Viewer = MN_VIEWER, b = bars(DAY, 0, 7)): ReadySetup =>
  ({ ...rangeSetup(rule, b, scores, [], now, v), id: rule.id });

test("WATCH with a side: the range, both trends, the level and side that fire, the window, stop and target (mn + en)", () => {
  const s = read(ASIAN, { daily: -60, h4: -50, atrD: 30 });
  expect(s.status).toBe("WATCH");
  expect(readyText(s, -60, AFTER_ASIAN)).toBe([
    "⏳ <b>Азийн хүрээний setup бэлэн</b> · 15:00 (УБ)",
    "Хүрээ: 3640.20 – 3665.80",
    "Өдрийн, 4 цагийн trend: доош",
    "👉 15 минутын лаа 3640.20-аас доош хаагдвал SELL дохио гарна (20:00 хүртэл)",
    "Stop: хүрээний дунд · Target: 3R",
  ].join("\n"));
  const en = readyText(read(ASIAN, { daily: 60, h4: 50, atrD: 30 }, AFTER_ASIAN, EN), 60, AFTER_ASIAN, EN)!;
  for (const part of ["⏳ <b>Asian range setup ready</b> · 15:00 (UB)", "Range: 3640.20 – 3665.80", "Daily and 4-hour trend: up", "A BUY signal fires if a 15-minute candle closes above 3665.80 (until 20:00)", "Target: 3R"]) expect(en).toContain(part);
  // New York's rule: its own window and target
  const ny = read(NY_OPEN, { daily: 60, h4: 50, atrD: 30 }, AFTER_NY, MN_VIEWER, bars(DAY, 12.5, 13.5));
  expect(readyText(ny, 60, AFTER_NY)).toContain("Нью-Йоркийн нээлтийн setup бэлэн</b> · 21:30 (УБ)");
  expect(readyText(ny, 60, AFTER_NY)).toContain("(02:00 хүртэл)");
  expect(readyText(ny, 60, AFTER_NY)).toContain("Target: 2R");
});

test("OFF before a breakout: one short line with the reading's reason (mn + en)", () => {
  // too few candles for the range
  const thin = read(ASIAN, { daily: 60, h4: 50, atrD: 30 }, AFTER_ASIAN, MN_VIEWER, bars(DAY, 4.5, 7));
  expect(thin.status).toBe("OFF");
  expect(readyText(thin, 60, AFTER_ASIAN)).toBe("⏸ Азийн хүрээний setup өнөөдөр орохгүй: Хүрээний дата дутуу");
  expect(readyText(read(ASIAN, { daily: 60, h4: 50, atrD: 30 }, AFTER_ASIAN, EN, bars(DAY, 4.5, 7)), 60, AFTER_ASIAN, EN)).toBe("⏸ No Asian range setup today: Range data is incomplete");
  // the daily trend too weak for New York
  const weak = read(NY_OPEN, { daily: 28, h4: 50, atrD: 30 }, AFTER_NY, MN_VIEWER, bars(DAY, 12.5, 13.5));
  expect(readyText(weak, 28, AFTER_NY)).toBe("⏸ Нью-Йоркийн нээлтийн setup өнөөдөр орохгүй: өдрийн trend-ийн хүч 28 &lt; 35");
  expect(readyText({ ...weak, headline: "x" }, 28, AFTER_NY, EN)).toBe("⏸ No New York opening setup today: daily trend strength 28 &lt; 35");
  // no daily trend: out for the day
  const flat = read(ASIAN, { daily: 0, h4: 50, atrD: 30 });
  expect(readyText(flat, 0, AFTER_ASIAN)).toBe("⏸ Азийн хүрээний setup өнөөдөр орохгүй: Өдрийн trend тодорхойгүй");
  // the trends disagree: out for now, the 4-hour trend can still turn inside the window
  const split = read(ASIAN, { daily: 60, h4: -50, atrD: 30 }, AFTER_ASIAN, EN);
  expect(readyText(split, 60, AFTER_ASIAN, EN)).toBe("⏸ No Asian range setup for now: The 4-hour trend disagrees with the daily. Possible if the 4-hour trend turns before 20:00.");
});

test("nothing to say before the range closes, after a breakout, after the window, on a stale feed or a weekend", () => {
  const scores = { daily: -60, h4: -50, atrD: 30 };
  expect(readyText(read(ASIAN, scores, new Date(DAY + 6.5 * 36e5), MN_VIEWER, bars(DAY, 0, 6.5)), -60, new Date(DAY + 6.5 * 36e5))).toBeNull(); // FORMING
  const broke = [...bars(DAY, 0, 7), { time: new Date(DAY + 7 * 36e5), open: 3642, high: 3643, low: 3600, close: 3610 }];
  const after = new Date(DAY + 7.25 * 36e5 + 6e4);
  expect(read(ASIAN, scores, after, MN_VIEWER, broke).status).toBe("ACTIVE");
  expect(readyText(read(ASIAN, scores, after, MN_VIEWER, broke), -60, after)).toBeNull();
  const late = new Date(DAY + 12 * 36e5 + 6e4);
  expect(readyText(read(ASIAN, scores, late), -60, late)).toBeNull(); // the entry window has closed
  expect(readyText(read(ASIAN, scores, new Date(DAY + 10 * 36e5)), -60, new Date(DAY + 10 * 36e5))).toBeNull(); // stale: no bar since 07:00
  const saturday = new Date(Date.UTC(2026, 10, 28, 7, 1));
  expect(readyText(read(ASIAN, scores, saturday, MN_VIEWER, bars(saturday.getTime() - 7 * 36e5 - 6e4, 0, 7)), -60, saturday)).toBeNull();
});

describe("sending", () => {
  let sent: { chat: string; html: string }[];
  const send = async (chat: string, html: string) => { sent.push({ chat, html }); return true; };
  const realSleep = telegramTiming.sleep;
  // the Asian range is ready (SELL), the New York ones are still forming
  const load = async (now: Date, v: Viewer): Promise<ReadyView> => ({
    setups: SESSION_RULES.map((rule) => ({ ...rangeSetup(rule, bars(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()), 0, 7), { daily: -60, h4: -50, atrD: 30 }, [], now, v), id: rule.id })),
    trend: { daily: -60, h4: -50 },
  });
  beforeEach(async () => {
    await resetDb();
    await db.execute(sql`TRUNCATE app_state`);
    sent = [];
    telegramTiming.sleep = async () => undefined;
  });
  afterEach(() => { telegramTiming.sleep = realSleep; });

  const member = async (email: string, chat: string, extra?: SQL) => {
    const u = await makeUser(email);
    await db.execute(sql`UPDATE users SET access_until = '2099-01-01', telegram_chat_id = ${chat} WHERE id = ${u.id}`);
    if (extra) await db.execute(sql`UPDATE users SET ${extra} WHERE id = ${u.id}`);
    return u;
  };

  test("once per rule per day: the next run, or a restart, sends nothing", async () => {
    await member("a@x.mn", "111");
    expect(await sendSetupReady(AFTER_ASIAN, { send, load })).toBe(1);
    expect(sent[0]).toEqual({ chat: "111", html: expect.stringContaining("Азийн хүрээний setup бэлэн") });
    expect(await sendSetupReady(new Date(AFTER_ASIAN.getTime() + 15 * 6e4), { send, load })).toBe(0);
    expect(sent).toHaveLength(1);
    const [row] = (await db.execute(sql`SELECT key FROM app_state WHERE key = ${readyKey("asian-breakout", AFTER_ASIAN)}`)).rows;
    expect(row).toBeTruthy();
    expect(readyKey("asian-breakout", AFTER_ASIAN)).toBe("ready:asian-breakout:2026-12-01");
    // the next day it is sent again
    expect(await sendSetupReady(new Date(AFTER_ASIAN.getTime() + 864e5), { send, load })).toBe(1);
  });

  test("not on weekends", async () => {
    await member("a@x.mn", "111");
    expect(await sendSetupReady(new Date(Date.UTC(2026, 10, 28, 7, 1)), { send, load })).toBe(0); // Saturday
    expect(await sendSetupReady(new Date(Date.UTC(2026, 10, 29, 7, 1)), { send, load })).toBe(0); // Sunday
    expect(sent).toHaveLength(0);
  });

  test("the morning brief's audience: a plan and a linked chat, not paused, not /brief off; each in their language", async () => {
    await member("a@x.mn", "111");
    await member("off@x.mn", "222", sql`brief_off = true`);
    await member("paused@x.mn", "333", sql`signals_paused = true`);
    await member("expired@x.mn", "444", sql`access_until = '2020-01-01'`);
    await makeUser("nochat@x.mn");
    await member("en@x.mn", "555", sql`locale = 'en'`);
    expect(await sendSetupReady(AFTER_ASIAN, { send, load })).toBe(2);
    expect(sent.map((s) => s.chat).sort()).toEqual(["111", "555"]);
    expect(sent.find((s) => s.chat === "555")!.html).toContain("Asian range setup ready");
  });
});
