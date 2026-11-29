import { vi, describe, it, expect, beforeEach, afterEach } from "vitest";
import { and, asc, count, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { GET, POST } from "@/app/api/feed/candles/route";
import { upsertCandles, SYMBOL } from "@/lib/ingest/prices";
import type { Setup, SetupsView } from "@/lib/setup/build";
import { resetDb } from "./helpers/db";

// The setups the signal job reads: an active one, completed by the bar the test sends.
const setupsRead = vi.hoisted(() => ({ calls: 0, view: null as unknown }));
vi.mock("@/lib/setup/build", async (orig) => ({
  ...(await orig<typeof import("@/lib/setup/build")>()),
  getSetupsCached: async () => { setupsRead.calls++; return setupsRead.view; },
}));

const TOKEN = "feed-secret";
const NOW = new Date("2026-11-24T09:00:30Z"); // a Tuesday, 30 s after the 08:45 bar closed
const M = 60, M15 = 15 * M, H = 3600, D = 86400;
const nowSec = Math.floor(NOW.getTime() / 1000);
type Item = [number, number, number, number, number];
const item = (t: number, c = 4000): Item => [t, c, c + 2, c - 2, c + 1];

const req = (method: "GET" | "POST", body?: unknown, token: string | null = TOKEN, headers: Record<string, string> = {}) =>
  new Request("http://x/api/feed/candles", { method, body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body), headers: { ...(token ? { "x-bot-token": token } : {}), ...headers } });
const post = async (bars: { tf: string; items: Item[] }[], extra: Record<string, unknown> = {}) => {
  const res = await POST(req("POST", { symbol: "XAUUSD.m", serverOffsetSec: 7200, bars, ...extra }));
  return { status: res.status, json: await res.json() };
};
const rows = (tf: string) => db.select().from(schema.candles).where(and(eq(schema.candles.symbol, SYMBOL), eq(schema.candles.timeframe, tf))).orderBy(asc(schema.candles.time));
const n = async (tf: string) => (await db.select({ c: count() }).from(schema.candles).where(eq(schema.candles.timeframe, tf)))[0].c;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  vi.stubEnv("FEED_TOKEN", TOKEN);
  setupsRead.calls = 0;
  setupsRead.view = { setups: [], candles: [], lastCandleAt: null, historyFrom: null } satisfies SetupsView;
  await resetDb();
  await db.delete(schema.signals);
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); });

describe("auth", () => {
  it("wants the feed token, compared like the tick feed's", async () => {
    expect((await POST(req("POST", {}, null))).status).toBe(401);
    expect((await POST(req("POST", {}, "nope"))).status).toBe(403);
    expect((await GET(req("GET", undefined, "nope"))).status).toBe(403);
    const res = await GET(req("GET", undefined, TOKEN, {}));
    expect(res.status).toBe(200);
    expect((await res.json()).latest).toEqual({ "1min": null, "5min": null, "15min": null, "1h": null, "4h": null, "1day": null });
    expect((await GET(new Request("http://x", { headers: { authorization: `Bearer ${TOKEN}` } }))).status).toBe(200);
  });
});

describe("validation", () => {
  it("rejects bad bars, other symbols, unknown timeframes and too many bars", async () => {
    const t = nowSec - 2 * M15;
    expect((await post([{ tf: "15min", items: [[t, 4000, 3999, 3990, 3995]] }])).status).toBe(400); // high below open
    expect((await post([{ tf: "15min", items: [[t, 4000, 4010, 4001, 4005]] }])).status).toBe(400); // low above open
    expect((await post([{ tf: "15min", items: [[t, 1, 2, 0.5, 1]] }])).status).toBe(400); // not a gold price
    expect((await post([{ tf: "30min", items: [item(t)] }])).status).toBe(400);
    expect((await post([{ tf: "15min", items: [item(t)] }], { symbol: "EURUSD" })).status).toBe(400);
    expect((await post([{ tf: "15min", items: [item(t)] }], { serverOffsetSec: "x" })).status).toBe(400);
    const many = Array.from({ length: 20_001 }, (_, i) => item(nowSec - (i + 2) * M));
    expect((await post([{ tf: "1min", items: many }])).status).toBe(400);
    expect((await POST(req("POST", "{not json"))).status).toBe(400);
    expect((await POST(req("POST", "{}", TOKEN, { "content-length": String(3 * 1024 * 1024) }))).status).toBe(413);
    expect(await n("15min")).toBe(0);
  });
});

describe("storing", () => {
  it("stores bars as XAUUSD, overwrites repeats, and answers the newest per timeframe", async () => {
    const m15 = [3, 2, 1].map((k) => item(nowSec - 30 - k * M15)); // 08:15, 08:30, 08:45 (all closed)
    const m1 = [3, 2].map((k) => item(nowSec - 30 - k * M));
    const r = await post([{ tf: "15min", items: m15 }, { tf: "1min", items: m1 }]);
    expect(r.status).toBe(200);
    expect(r.json.stored).toEqual({ "15min": 3, "1min": 2 });
    expect(r.json.latest["15min"]).toBe(nowSec - 30 - M15);
    expect(r.json.latest["1min"]).toBe(nowSec - 30 - 2 * M);
    expect(r.json.latest["1h"]).toBeNull();
    // the robot resends from two bars before the newest: the overlap is overwritten, not duplicated
    await post([{ tf: "15min", items: [item(nowSec - 30 - 2 * M15, 4100), item(nowSec - 30 - M15, 4100)] }]);
    const kept = await rows("15min");
    expect(kept).toHaveLength(3);
    expect(kept.at(-1)!.close).toBe(4101);
    expect((await (await GET(req("GET"))).json()).latest["15min"]).toBe(nowSec - 30 - M15);
  });

  it("leaves out the bar still forming and anything in the weekend close", async () => {
    const forming = nowSec - 30; // 09:00, closes 09:15
    const saturday = Date.parse("2026-11-21T12:00:00Z") / 1000;
    const r = await post([{ tf: "15min", items: [item(forming), item(saturday), item(nowSec - 30 - M15)] }]);
    expect(r.json.stored).toEqual({ "15min": 1 });
    expect((await rows("15min")).map((c) => c.time.toISOString())).toEqual(["2026-11-24T08:45:00.000Z"]);
  });

  it("keeps M1 for 45 days and M5 for 180", async () => {
    await post([
      { tf: "1min", items: [item(nowSec - 46 * D), item(nowSec - 43 * D), item(nowSec - 5 * M)] },
      { tf: "5min", items: [item(nowSec - 181 * D), item(nowSec - 179 * D), item(nowSec - 10 * M)] },
    ]);
    expect(await n("1min")).toBe(2);
    expect(await n("5min")).toBe(2);
  });

  it("broker H4 and D1 bars replace the stored ones they cover, so UTC-hour rows and broker-hour rows never mix", async () => {
    // older rows on UTC hours, including a copy of a bar still forming at 08:00
    const day = Date.parse("2026-11-23T00:00:00Z");
    await upsertCandles(SYMBOL, "4h", [0, 4, 8, 12, 16, 20, 24, 28, 32].map((h) => ({ time: new Date(day + h * H * 1000), open: 1000, high: 1001, low: 999, close: 1000 })));
    // the broker's clock is UTC+2: its H4 bars open at 22, 02, 06 … UTC
    const first = day / 1000 + 2 * H; // Mon 02:00 UTC
    const broker = Array.from({ length: 7 }, (_, i) => item(first + i * 4 * H)); // 02:00 Mon … 02:00 Tue
    await post([{ tf: "4h", items: broker }]);
    const got = (await rows("4h")).map((c) => c.time.toISOString().slice(5, 16));
    // Mon 00:00 stays (before the first bar sent); everything from Mon 02:00 to two bars past the last is the robot's
    expect(got).toEqual(["11-23T00:00", "11-23T02:00", "11-23T06:00", "11-23T10:00", "11-23T14:00", "11-23T18:00", "11-23T22:00", "11-24T02:00"]);
  });
});

describe("signals on a new closed bar", () => {
  const live = (at: Date): Setup => ({
    id: "asian-breakout", name: "Азийн хүрээний breakout", rule: "…", status: "ACTIVE", side: "BUY", headline: "BUY", detail: "…",
    entry: 4006, stop: 4000, target: 4018, band: { high: 4002, low: 3998 }, checks: [], at,
    history: { n: 152, winPct: 34.1, avgR: -0.01, profitFactor: 0.99 }, recent: { n: 152, winPct: 34.1, avgR: -0.01, profitFactor: 0.99 },
  });

  it("the bar that just closed sets off the signal job at once; history and repeats do not", async () => {
    const closedAt = new Date((nowSec - 30) * 1000); // 09:00, when the 08:45 bar closed
    setupsRead.view = { setups: [live(closedAt)], candles: [], lastCandleAt: closedAt, historyFrom: null } satisfies SetupsView;

    // a history chunk from 2019 is stored without running anything
    const old = Date.parse("2019-01-02T10:00:00Z") / 1000;
    await post([{ tf: "15min", items: [item(old), item(old + M15)] }]);
    expect(setupsRead.calls).toBe(0);
    expect(await db.select().from(schema.signals)).toHaveLength(0);

    await post([{ tf: "15min", items: [item(nowSec - 30 - 2 * M15), item(nowSec - 30 - M15)] }]);
    expect(setupsRead.calls).toBeGreaterThan(0);
    const sig = await db.select().from(schema.signals);
    expect(sig).toHaveLength(1);
    expect(sig[0]).toMatchObject({ setupId: "asian-breakout", side: "BUY", entry: 4006 });
    expect(sig[0].sentTo).toBeGreaterThanOrEqual(0); // sent (to nobody linked here), not marked late

    // the robot sends the same bars again 15 s later: no new bar, no new run
    const calls = setupsRead.calls;
    await post([{ tf: "15min", items: [item(nowSec - 30 - M15)] }]);
    expect(setupsRead.calls).toBe(calls);
  });
});
