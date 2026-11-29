import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { recordTick, recordBackupTick } from "@/lib/feed";
import { FEED_SETTLE_MS, beat, health, reportError, resetErrorMemory, watchFeedMode } from "@/lib/monitor";
import { resetDb } from "./helpers/db";
import { makeUser } from "./helpers/users";

let sent: { chat: string; html: string }[];
const send = async (chat: string, html: string) => { sent.push({ chat, html }); return true; };
const tue = new Date("2026-11-24T10:00:00Z");
const at = (ms: number) => new Date(tue.getTime() + ms);

beforeEach(async () => {
  await resetDb();
  await db.execute(sql`TRUNCATE app_state`);
  resetErrorMemory();
  sent = [];
  const admin = await makeUser("adm@x.mn", "ADMIN");
  await db.execute(sql`UPDATE users SET telegram_chat_id = '999' WHERE id = ${admin.id}`);
});

describe("feed mode alerts", () => {
  test("the first reading is only remembered", async () => {
    await recordTick({ symbol: "XAUUSD", bid: 4200, ask: 4200.3 }, tue);
    expect(await watchFeedMode(tue, send)).toBeNull();
    expect(sent).toHaveLength(0);
  });
  test("MT5 going quiet is told once it has lasted, with the backup taking over, and its return is told too", async () => {
    await recordTick({ symbol: "XAUUSD", bid: 4200, ask: 4200.3 }, tue);
    await watchFeedMode(tue, send);
    // MT5 stops; the backup keeps the price going
    await recordBackupTick({ bid: 4201, ask: 4201.3, source: "backup:swissquote" }, at(60_000));
    expect(await watchFeedMode(at(60_000), send)).toBeNull(); // not yet: a short gap is not an outage
    await recordBackupTick({ bid: 4201, ask: 4201.3, source: "backup:swissquote" }, at(60_000 + FEED_SETTLE_MS));
    expect(await watchFeedMode(at(60_000 + FEED_SETTLE_MS), send)).toBe("backup");
    expect(await watchFeedMode(at(60_000 + FEED_SETTLE_MS + 1000), send)).toBeNull(); // once
    expect(sent).toHaveLength(1);
    expect(sent[0].html).toContain("нөөц");
    const back = at(10 * 60_000);
    await recordTick({ symbol: "XAUUSD", bid: 4202, ask: 4202.3 }, back);
    await watchFeedMode(back, send);
    await recordTick({ symbol: "XAUUSD", bid: 4202, ask: 4202.3 }, new Date(back.getTime() + FEED_SETTLE_MS));
    expect(await watchFeedMode(new Date(back.getTime() + FEED_SETTLE_MS), send)).toBe("mt5");
    expect(sent).toHaveLength(2);
    expect(sent[1].html).toContain("MT5");
  });
  test("no price from anywhere is told as an outage", async () => {
    await recordTick({ symbol: "XAUUSD", bid: 4200, ask: 4200.3 }, tue);
    await watchFeedMode(tue, send);
    await watchFeedMode(at(60_000), send);
    expect(await watchFeedMode(at(60_000 + FEED_SETTLE_MS), send)).toBe("down");
    expect(sent[0].html).toContain("тасарлаа");
  });
  test("the weekend close and the Monday return of MT5 are not alerts", async () => {
    await recordTick({ symbol: "XAUUSD", bid: 4200, ask: 4200.3 }, new Date("2026-11-27T20:59:00Z"));
    await watchFeedMode(new Date("2026-11-27T20:59:00Z"), send);
    for (const iso of ["2026-11-27T21:05:00Z", "2026-11-27T21:30:00Z"]) await watchFeedMode(new Date(iso), send);
    const mon = new Date("2026-11-30T00:10:00Z");
    for (const ms of [0, FEED_SETTLE_MS]) {
      await recordTick({ symbol: "XAUUSD", bid: 4200, ask: 4200.3 }, new Date(mon.getTime() + ms));
      await watchFeedMode(new Date(mon.getTime() + ms), send);
    }
    expect(sent).toHaveLength(0);
  });
});

describe("server errors", () => {
  test("an error is told to the admins once an hour, however often it happens", async () => {
    await reportError(new Error("boom at line 1\nstack"), "GET /demo", tue, send);
    await reportError(new Error("boom at line 1\nother stack"), "GET /demo", at(5 * 60_000), send);
    expect(sent).toHaveLength(1);
    expect(sent[0].html).toContain("GET /demo");
    expect(sent[0].html).toContain("boom at line 1");
    expect(sent[0].html).not.toContain("stack");
    await reportError(new Error("boom at line 1"), "GET /demo", at(61 * 60_000), send);
    expect(sent).toHaveLength(2);
  });
  test("text from the error is escaped, and Next.js's own control flow is not an error", async () => {
    await reportError(new Error("<b>x</b>"), "POST /api/demo", tue, send);
    expect(sent[0].html).toContain("&lt;b&gt;");
    await reportError(Object.assign(new Error("NEXT_REDIRECT"), { digest: "NEXT_REDIRECT;replace;/login" }), "GET /x", tue, send);
    await reportError(Object.assign(new Error("not found"), { digest: "NEXT_HTTP_ERROR_FALLBACK;404" }), "GET /y", tue, send);
    expect(sent).toHaveLength(1);
  });
  test("a flood of different errors is capped", async () => {
    for (let i = 0; i < 40; i++) await reportError(new Error(`e${i}`), "GET /x", tue, send);
    expect(sent.length).toBeLessThanOrEqual(10);
  });
});

describe("health", () => {
  test("healthy with the database up and a recent scheduler beat", async () => {
    await beat(tue);
    expect(await health(at(60_000), { scheduler: true })).toMatchObject({ ok: true, db: true, scheduler: { ok: true } });
  });
  test("a scheduler that stopped beating is unhealthy", async () => {
    await beat(tue);
    expect(await health(at(6 * 60_000), { scheduler: true })).toMatchObject({ ok: false, scheduler: { ok: false } });
  });
  test("without a scheduler on this server, its beat is not required", async () => {
    expect(await health(tue, { scheduler: false })).toMatchObject({ ok: true, db: true });
  });
});
