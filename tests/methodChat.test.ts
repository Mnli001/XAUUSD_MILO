import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import type { User } from "@/lib/db/schema";
import { resetDb } from "./helpers/db";
import { makeUser } from "./helpers/users";

// The Anthropic SDK, faked: each test sets what the next streamed turn says and calls.
type Block = { type: "text"; text: string } | { type: "tool_use"; id: string; name: string; input: unknown };
let nextTurn: { content: Block[]; stop_reason: string } = { content: [{ type: "text", text: "Ямар timeframe?" }], stop_reason: "end_turn" };
const streamCalls: Record<string, unknown>[] = [];
vi.mock("@anthropic-ai/sdk", () => ({
  default: class {
    messages = {
      stream: (params: Record<string, unknown>) => {
        streamCalls.push(params);
        let onText: (s: string) => void = () => {};
        const turn = nextTurn;
        return {
          on(ev: string, cb: (s: string) => void) { if (ev === "text") onText = cb; return this; },
          async finalMessage() {
            for (const b of turn.content) if (b.type === "text") onText(b.text);
            if (turn.stop_reason === "throw") throw new Error("boom");
            return { content: turn.content, stop_reason: turn.stop_reason };
          },
        };
      },
    };
  },
}));

let session: User | null = null;
const requireAdmin = vi.fn(async () => {
  if (!session) throw new Error("NEXT_REDIRECT /login");
  if (session.role !== "ADMIN") throw new Error("NEXT_HTTP_ERROR_FALLBACK;404");
  return session;
});
vi.mock("@/lib/auth", () => ({ getSessionUser: async () => session, requireAdmin: () => requireAdmin(), requireUser: async () => session }));
vi.mock("next/headers", () => ({ headers: async () => new Headers(), cookies: async () => ({ get: () => undefined, set: () => {} }) }));

import { POST } from "@/app/api/method-chat/route";
import AdminMethodsPage from "@/app/admin/methods/page";
import { LIMITS } from "@/lib/rateLimit";
import {
  MAX_TURNS, SAVE_NUDGE, aggregate, buildMessages, hasFinishedInterview, methodResultSchema, methodsOverview, tradesBucket, type MethodResult,
} from "@/lib/methodChat";

const send = (message: unknown, raw?: string) => POST(new Request("https://site.mn/api/method-chat", { method: "POST", body: raw ?? JSON.stringify({ message }) }));
const good: MethodResult = {
  methods: ["smc_order_block", "fvg"], timeframes: ["M15", "H1"], sessions: ["london"], entryRules: "OB retest + FVG", stopRule: "below OB",
  targetRule: "2R", riskPct: 1, tradesPerDayWanted: 2, experience: "intermediate", wants: "more London setups", dislikes: "too few signals", summary: "Trades SMC order blocks in London.",
};
const KEY = process.env.ANTHROPIC_API_KEY;

beforeEach(async () => {
  await resetDb();
  session = null;
  streamCalls.length = 0;
  nextTurn = { content: [{ type: "text", text: "Ямар timeframe?" }], stop_reason: "end_turn" };
  process.env.ANTHROPIC_API_KEY = "test-key";
  requireAdmin.mockClear();
});
afterEach(() => { if (KEY === undefined) delete process.env.ANTHROPIC_API_KEY; else process.env.ANTHROPIC_API_KEY = KEY; });

describe("POST /api/method-chat", () => {
  it("is for signed-in members only", async () => {
    expect((await send("hi")).status).toBe(401);
    expect(streamCalls).toHaveLength(0);
  });

  it("says 503 when no API key is set, before calling the model", async () => {
    session = await makeUser("a@x.mn");
    delete process.env.ANTHROPIC_API_KEY;
    expect((await send("hi")).status).toBe(503);
    expect(streamCalls).toHaveLength(0);
  });

  it("rejects bodies over 4 KB and bad bodies", async () => {
    session = await makeUser("a@x.mn");
    expect((await send(null, JSON.stringify({ message: "x".repeat(5000) }))).status).toBe(413);
    expect((await send(null, "{not json")).status).toBe(400);
    expect((await send("   ")).status).toBe(400);
    expect((await send("x".repeat(1001))).status).toBe(400);
  });

  it("streams the reply, stores the turn and caches the system prompt on a Haiku-class model", async () => {
    session = await makeUser("a@x.mn");
    const res = await send("XAU/USD");
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("Ямар timeframe?");
    const p = streamCalls[0] as { model: string; max_tokens: number; system: { cache_control?: unknown; text: string }[]; tools: { name: string }[] };
    expect(p.model).toMatch(/haiku/);
    expect(p.max_tokens).toBeLessThanOrEqual(600);
    expect(p.system[0].cache_control).toEqual({ type: "ephemeral" });
    expect(p.system[0].text).toMatch(/Mongolian/);
    expect(p.tools.map((t) => t.name)).toEqual(["save_method"]);
    const [row] = await db.select().from(schema.methodInterviews).where(eq(schema.methodInterviews.userId, session.id));
    expect(row.status).toBe("open");
    expect(row.transcript).toEqual([{ role: "user", text: "XAU/USD" }, { role: "assistant", text: "Ямар timeframe?" }]);
  });

  it("interviews English readers in English", async () => {
    const u = await makeUser("en@x.mn");
    await db.update(schema.users).set({ locale: "en" }).where(eq(schema.users.id, u.id));
    session = { ...u, locale: "en" };
    await (await send("gold")).text();
    expect((streamCalls[0] as { system: { text: string }[] }).system[0].text).toMatch(/Interview language: English/);
  });

  it("limits each member to 30 messages an hour", async () => {
    session = await makeUser("a@x.mn");
    expect(LIMITS.methodChat.max).toBe(30);
    const statuses: number[] = [];
    for (let i = 0; i < 30; i++) { const r = await send(`m${i}`); statuses.push(r.status); await r.text(); }
    expect(statuses).not.toContain(429); // (every 13th is the turn cap's 409, which still counts toward the limit)
    const calls = streamCalls.length;
    expect((await send("one more")).status).toBe(429);
    expect(streamCalls).toHaveLength(calls);
  });

  it("saves a valid save_method call and finishes the interview", async () => {
    session = await makeUser("a@x.mn");
    nextTurn = { content: [{ type: "text", text: "Баярлалаа!" }, { type: "tool_use", id: "t1", name: "save_method", input: good }], stop_reason: "tool_use" };
    expect(await (await send("2 trades a day")).text()).toBe("Баярлалаа!\u0004done");
    const [row] = await db.select().from(schema.methodInterviews);
    expect(row.status).toBe("done");
    expect(row.result).toEqual(good);
    expect(await hasFinishedInterview(session.id)).toBe(true);
  });

  it("ignores an invalid or cut-off save_method call and keeps the interview open", async () => {
    session = await makeUser("a@x.mn");
    nextTurn = { content: [{ type: "tool_use", id: "t1", name: "save_method", input: { ...good, methods: ["astrology"] } }], stop_reason: "tool_use" };
    await (await send("a")).text();
    nextTurn = { content: [{ type: "tool_use", id: "t2", name: "save_method", input: good }], stop_reason: "max_tokens" };
    await (await send("b")).text();
    const [row] = await db.select().from(schema.methodInterviews);
    expect(row.status).toBe("open");
    expect(row.result).toBeNull();
    expect(row.transcript.map((x) => x.text)).toEqual(["a", "…", "b", "…"]);
  });

  it("stores nothing when the model call fails, and says so at the end of the stream", async () => {
    session = await makeUser("a@x.mn");
    nextTurn = { content: [], stop_reason: "throw" };
    expect(await (await send("a")).text()).toBe("\u0004error");
    const [row] = await db.select().from(schema.methodInterviews);
    expect(row.transcript).toEqual([]);
  });

  it("tells the model to wrap up near the end and closes an interview that hit the turn cap", async () => {
    session = await makeUser("a@x.mn");
    const transcript = Array.from({ length: MAX_TURNS }, (_, i) => [{ role: "user" as const, text: `q${i}` }, { role: "assistant" as const, text: `a${i}` }]).flat();
    expect(JSON.stringify(buildMessages(transcript.slice(0, 18), "x").at(-1))).toContain(SAVE_NUDGE);
    expect(JSON.stringify(buildMessages(transcript.slice(0, 4), "x").at(-1))).not.toContain(SAVE_NUDGE);
    await db.insert(schema.methodInterviews).values({ userId: session.id, locale: "mn", transcript });
    expect((await send("more")).status).toBe(409);
    expect(streamCalls).toHaveLength(0);
    const [row] = await db.select().from(schema.methodInterviews);
    expect(row.status).toBe("done");
    expect(await hasFinishedInterview(session.id)).toBe(false); // closed without a result
  });
});

describe("save_method validation", () => {
  it("accepts the documented shape and drops duplicates", () => {
    const r = methodResultSchema.parse({ ...good, methods: ["fvg", "fvg"] });
    expect(r.methods).toEqual(["fvg"]);
  });
  it("rejects methods outside the taxonomy, missing fields, empty methods and odd numbers", () => {
    expect(methodResultSchema.safeParse({ ...good, methods: ["magic"] }).success).toBe(false);
    expect(methodResultSchema.safeParse({ ...good, methods: [] }).success).toBe(false);
    expect(methodResultSchema.safeParse({ ...good, summary: "" }).success).toBe(false);
    expect(methodResultSchema.safeParse({ ...good, riskPct: 500 }).success).toBe(false);
    expect(methodResultSchema.safeParse({ ...good, tradesPerDayWanted: 2.5 }).success).toBe(false);
    expect(methodResultSchema.safeParse({ ...good, experience: "guru" }).success).toBe(false);
    expect(methodResultSchema.safeParse({ ...good, wants: undefined }).success).toBe(false);
  });
});

describe("admin totals", () => {
  const fixtures: MethodResult[] = [
    good,
    { ...good, methods: ["fvg", "fibonacci"], timeframes: ["M5"], sessions: ["new_york", "london"], tradesPerDayWanted: 5, experience: "beginner" },
    { ...good, methods: ["fvg"], timeframes: ["M15"], sessions: ["asia"], tradesPerDayWanted: null, experience: null },
  ];

  it("ranks methods by how many members use them", () => {
    const s = aggregate(fixtures);
    expect(s.total).toBe(3);
    expect(s.methods).toEqual([{ key: "fvg", count: 3 }, { key: "fibonacci", count: 1 }, { key: "smc_order_block", count: 1 }]);
    expect(s.timeframes[0]).toEqual({ key: "M15", count: 2 });
    expect(s.sessions[0]).toEqual({ key: "london", count: 2 });
    expect(s.tradesPerDay).toEqual([{ key: "2-3", count: 1 }, { key: "4-5", count: 1 }, { key: "?", count: 1 }]);
    expect(s.experience.find((e) => e.key === "?")?.count).toBe(1);
  });

  it("buckets trades per day", () => {
    expect([0, 1, 2, 3, 4, 5, 6, 10, 11, null].map(tradesBucket)).toEqual(["0-1", "0-1", "2-3", "2-3", "4-5", "4-5", "6-10", "6-10", "10+", "?"]);
  });

  it("reads only finished interviews and never shows an email or user id", async () => {
    const a = await makeUser("secret-person@x.mn"), b = await makeUser("b@x.mn");
    await db.insert(schema.methodInterviews).values([
      { userId: a.id, locale: "mn", status: "done", result: fixtures[0] },
      { userId: b.id, locale: "en", status: "done", result: fixtures[1] },
      { userId: b.id, locale: "en", status: "open", result: null },
      { userId: b.id, locale: "en", status: "done", result: { broken: true } },
    ]);
    const o = await methodsOverview();
    expect(o.stats.total).toBe(2);
    expect(o.latest).toHaveLength(2);
    const text = JSON.stringify(o);
    for (const secret of [a.id, b.id, a.email, "secret-person"]) expect(text).not.toContain(secret);
    expect(o.latest[0].tag).toMatch(/^[0-9a-f]{8}$/);
  });

  it("keeps a deleted member's answer in the totals", async () => {
    const a = await makeUser("gone@x.mn");
    await db.insert(schema.methodInterviews).values({ userId: a.id, locale: "mn", status: "done", result: good });
    await db.delete(schema.users).where(eq(schema.users.id, a.id));
    const o = await methodsOverview();
    expect(o.stats.total).toBe(1);
    expect(o.latest[0].tag).toBe("deleted");
  });

  it("the admin page is guarded by requireAdmin", async () => {
    await expect(AdminMethodsPage()).rejects.toThrow(/login/);
    session = await makeUser("member@x.mn");
    await expect(AdminMethodsPage()).rejects.toThrow(/404/);
    session = await makeUser("owner@x.mn", "ADMIN");
    await expect(AdminMethodsPage()).resolves.toBeTruthy();
    expect(requireAdmin).toHaveBeenCalledTimes(3);
  });
});
