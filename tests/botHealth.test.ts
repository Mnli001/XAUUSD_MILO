import { sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { checkRobotHealth } from "@/lib/bot/health";
import { DEFAULT_LIVE_CONFIG } from "@/lib/bot/live";
import { getLiveView } from "@/lib/bot/liveDb";
import { resetDb } from "./helpers/db";
import { makeUser } from "./helpers/users";

let sent: { chat: string; html: string }[];
let pushed: { userId: string; title: string }[];
const deps = {
  send: async (chat: string, html: string) => { sent.push({ chat, html }); return true; },
  push: async (userId: string, m: { title: string }) => { pushed.push({ userId, title: m.title }); return 1; },
};
const T0 = new Date(Date.UTC(2026, 10, 24, 12)); // a Tuesday, gold open
const at = (min: number) => new Date(T0.getTime() + min * 6e4);
const toUser = (chat: string) => sent.filter((s) => s.chat === chat);

async function member(email: string, chat: string | null = "111") {
  const u = await makeUser(email);
  await db.execute(sql`UPDATE users SET access_until = '2027-01-01', telegram_chat_id = ${chat} WHERE id = ${u.id}`);
  return u;
}
type BotRow = typeof schema.botLive.$inferInsert;
async function bot(userId: string, login: string, set: Partial<BotRow> & { reason?: string; guard?: string; algo?: number } = {}) {
  const { reason = "Waiting for the site's setup signal", guard = "", algo, ...row } = set;
  const status = { reason, guard, algo, account: { mode: "DEMO" } };
  await db.insert(schema.botLive).values({ userId, login, config: DEFAULT_LIVE_CONFIG, state: "RUNNING", startedAt: at(-60), lastSeenAt: T0, status, ...row })
    .onConflictDoUpdate({ target: [schema.botLive.userId, schema.botLive.login], set: { status, ...row } });
}

beforeEach(async () => {
  await resetDb();
  await db.execute(sql`TRUNCATE app_state`);
  sent = [];
  pushed = [];
});

test("offline: one alert, no repeat, one back-to-normal", async () => {
  const u = await member("a@x.mn");
  await bot(u.id, "5551234", { lastSeenAt: at(-6) });
  expect(await checkRobotHealth(T0, deps)).toBe(1);
  expect(toUser("111")[0].html).toContain("MT5 унтарсан эсвэл интернэт тасарсан");
  expect(toUser("111")[0].html).toContain("••••1234");
  expect(await checkRobotHealth(at(1), deps)).toBe(0);
  expect(await checkRobotHealth(at(30), deps)).toBe(0);
  await bot(u.id, "5551234", { lastSeenAt: at(31) });
  expect(await checkRobotHealth(at(31), deps)).toBe(1);
  expect(sent[1].html).toContain("хэвийн");
  expect(await checkRobotHealth(at(32), deps)).toBe(0);
  expect(sent).toHaveLength(2);
});

test("Algo Trading off: told once; a quiet robot with no order is not a recovery, an entry is", async () => {
  const u = await member("a@x.mn");
  await bot(u.id, "1", { reason: "Setup: BUY 4006.00 SL 4000.00 TP 4024.00 · Algo Trading is off or the broker has closed trading" });
  expect(await checkRobotHealth(T0, deps)).toBe(1);
  expect(sent[0].html).toContain("Algo Trading унтраалттай");
  await bot(u.id, "1", { lastSeenAt: at(1), reason: "Waiting for the site's setup signal" });
  expect(await checkRobotHealth(at(1), deps)).toBe(0);
  await bot(u.id, "1", { lastSeenAt: at(2), reason: "Setup: BUY 4006.00 SL 4000.00 TP 4024.00 · entered" });
  expect(await checkRobotHealth(at(2), deps)).toBe(1);
  expect(sent[1].html).toContain("хэвийн");
});

test("robot v3.97 algo flag: off with no order live alerts, on again clears it, whatever the reason says", async () => {
  const u = await member("a@x.mn");
  await bot(u.id, "1", { algo: 0 });
  expect(await checkRobotHealth(T0, deps)).toBe(1);
  expect(sent[0].html).toContain("Algo Trading унтраалттай");
  expect(await checkRobotHealth(at(1), deps)).toBe(0);
  await bot(u.id, "1", { lastSeenAt: at(2), algo: 1, reason: "Waiting · Algo Trading is off" }); // the flag wins over the text
  expect(await checkRobotHealth(at(2), deps)).toBe(1);
  expect(sent[1].html).toContain("хэвийн");
  expect((await getLiveView(u.id, at(2), "1")).problem).toBeNull();
  await bot(u.id, "1", { lastSeenAt: at(3), algo: 0 });
  expect((await getLiveView(u.id, at(3), "1")).problem).toBe("ALGO_OFF");
});

test("loss stops (the robot's guard or a run's loss stop) and an old robot file each alert once", async () => {
  const a = await member("a@x.mn", "111"), b = await member("b@x.mn", "222"), c = await member("c@x.mn", "333");
  await bot(a.id, "1", { guard: "LOSS_DAY" });
  await bot(b.id, "2", { state: "STOPPED", stopReason: "DAILY_LOSS", lastSeenAt: at(-120) });
  await bot(c.id, "3", { state: "STOPPED", stopReason: "OLD_ROBOT" });
  expect(await checkRobotHealth(T0, deps)).toBe(3);
  expect(toUser("111")[0].html).toContain("алдагдлын хязгаар");
  expect(toUser("222")[0].html).toContain("алдагдлын хязгаар");
  expect(toUser("333")[0].html).toContain("XauBot.ex5");
  expect(await checkRobotHealth(at(1), deps)).toBe(0);
  // the member starts the new file: back to normal
  await bot(c.id, "3", { state: "RUNNING", stopReason: null, lastSeenAt: at(2) });
  expect(await checkRobotHealth(at(2), deps)).toBe(1);
  expect(toUser("333")[1].html).toContain("хэвийн");
});

test("silent at the weekend and in the first hour after the reopen", async () => {
  const u = await member("a@x.mn");
  await bot(u.id, "1", { lastSeenAt: new Date(Date.UTC(2026, 10, 27, 20)) });
  expect(await checkRobotHealth(new Date(Date.UTC(2026, 10, 28, 12)), deps)).toBe(0); // Saturday
  expect(await checkRobotHealth(new Date(Date.UTC(2026, 10, 29, 22, 30)), deps)).toBe(0); // Sunday, just reopened
  expect(await checkRobotHealth(new Date(Date.UTC(2026, 10, 30, 0, 30)), deps)).toBe(1); // Monday, still offline
});

test("robots not started, stopped by hand, or of members without access are left alone", async () => {
  const u = await member("a@x.mn");
  const gone = await member("g@x.mn", "222");
  await db.execute(sql`UPDATE users SET access_until = '2020-01-01' WHERE id = ${gone.id}`);
  await bot(u.id, "1", { state: "STOPPED", stopReason: "MANUAL", lastSeenAt: at(-600) });
  await bot(u.id, "2", { state: "STOPPED", stopReason: null, lastSeenAt: null, startedAt: null });
  await bot(gone.id, "3", { lastSeenAt: at(-600) });
  expect(await checkRobotHealth(T0, deps)).toBe(0);
  // stopping an alerted robot by hand forgets it without a message
  await bot(u.id, "1", { state: "RUNNING", lastSeenAt: at(-10) });
  expect(await checkRobotHealth(T0, deps)).toBe(1);
  await bot(u.id, "1", { state: "STOPPED", stopReason: "MANUAL" });
  expect(await checkRobotHealth(at(1), deps)).toBe(0);
  expect(sent).toHaveLength(1);
});

test("a member without Telegram gets a push", async () => {
  const u = await member("a@x.mn", null);
  await bot(u.id, "1", { lastSeenAt: at(-6) });
  expect(await checkRobotHealth(T0, deps)).toBe(1);
  expect(pushed).toEqual([{ userId: u.id, title: expect.stringContaining("Robot-д асуудал гарлаа") }]);
});

test("a skipped signal is told once with its reason: the robot's problem, or not taken in time", async () => {
  const off = await member("off@x.mn", "111"), slow = await member("slow@x.mn", "222"), ok = await member("ok@x.mn", "333");
  await bot(off.id, "1", { lastSeenAt: at(-10) });
  await bot(slow.id, "2", { reason: "Setup: BUY 4006.00 SL 4000.00 TP 4024.00 · price already ran 0.45R past the entry" });
  await bot(ok.id, "3");
  await db.insert(schema.signals).values({ key: "k1", setupId: "asian-breakout", name: "Asian range breakout", side: "BUY", entry: 4006, stop: 4000, target: 4024, createdAt: at(-1), sentTo: 3 });
  await db.insert(schema.botEntries).values({ userId: ok.id, login: "3", ticket: "9", side: "BUY", openedAt: T0, openPrice: 4006, lots: 0.01, cBuy: 0, cSell: 0, cTotal: 0, session: "asian" });

  await checkRobotHealth(T0, deps);
  const skips = () => sent.filter((x) => x.html.includes("Энэ дохиог алгаслаа"));
  expect(skips().map((x) => x.chat)).toEqual(["111"]); // the offline robot at once; the others still have time
  expect(skips()[0].html).toContain("учир нь MT5 унтарсан");
  await db.execute(sql`UPDATE bot_live SET last_seen_at = ${at(10)} WHERE login <> '1'`);
  await checkRobotHealth(at(10), deps);
  expect(skips()).toHaveLength(1);

  await bot(slow.id, "2", { lastSeenAt: at(30), reason: "Setup: BUY 4006.00 SL 4000.00 TP 4024.00 · price already ran 0.45R past the entry" });
  await bot(ok.id, "3", { lastSeenAt: at(30) });
  await checkRobotHealth(at(30), deps); // 31 minutes after the signal
  expect(skips().map((x) => x.chat)).toEqual(["111", "222"]);
  expect(skips()[1].html).toContain("30 минутын дотор");
  expect(skips()[1].html).toContain("0.45R");
  await checkRobotHealth(at(31), deps);
  expect(skips()).toHaveLength(2);
});

test("more than half of the running robots offline at once: one admin alert, no member alerts", async () => {
  const admin = await makeUser("adm@x.mn", "ADMIN");
  await db.execute(sql`UPDATE users SET telegram_chat_id = '999' WHERE id = ${admin.id}`);
  for (let i = 0; i < 4; i++) {
    const u = await member(`m${i}@x.mn`, `10${i}`);
    await bot(u.id, String(i), { lastSeenAt: i < 3 ? at(-10) : T0 });
  }
  expect(await checkRobotHealth(T0, deps)).toBe(0);
  expect(await checkRobotHealth(at(1), deps)).toBe(0);
  expect(sent.map((s) => s.chat)).toEqual(["999"]);
  expect(sent[0].html).toContain("3/4");
  // the robots are back: the admins hear it, the members never heard of it
  await db.execute(sql`UPDATE bot_live SET last_seen_at = ${at(5)}`);
  expect(await checkRobotHealth(at(5), deps)).toBe(0);
  expect(sent.map((s) => s.chat)).toEqual(["999", "999"]);
});

test("the Robot page's live view names the problem", async () => {
  const u = await member("a@x.mn");
  await bot(u.id, "1", { lastSeenAt: at(-6) });
  expect((await getLiveView(u.id, T0)).problem).toBe("OFFLINE");
  await bot(u.id, "1", { lastSeenAt: T0 });
  expect((await getLiveView(u.id, T0)).problem).toBeNull();
});
