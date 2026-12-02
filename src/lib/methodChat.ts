import { createHash } from "node:crypto";
import type Anthropic from "@anthropic-ai/sdk";
import { and, desc, eq, isNotNull } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "./db";
import type { Locale } from "./i18n";

/**
 * "Таны арга барил": a short AI interview that learns how a member trades, so the owner can see which methods
 * people use (/admin/methods) and decide what to build next. The route is app/api/method-chat; this file holds the
 * prompt, the save_method tool, its validation, storage and the admin totals.
 */

/** Haiku-class: a friendly one-question-at-a-time interview needs no deep reasoning, and it runs for every member. */
export const METHOD_MODEL = "claude-haiku-5-5";
export const MAX_OUTPUT_TOKENS = 600;
/** Member messages per interview; from SAVE_NUDGE_TURN on, the model is told to wrap up and save. */
export const MAX_TURNS = 12;
export const SAVE_NUDGE_TURN = 10;
export const MAX_MESSAGE_CHARS = 1000;
const MAX_STORED_CHARS = 2000;

export const METHODS = [
  "session_breakout", "smc_order_block", "fvg", "ict_silver_bullet", "ict_ote", "fibonacci", "support_resistance", "trendline",
  "moving_average", "rsi_macd", "price_action", "volume_profile", "news", "scalping", "swing", "other",
] as const;
export const TIMEFRAMES = ["M1", "M5", "M15", "M30", "H1", "H4", "D1", "W1"] as const;
export const SESSIONS = ["asia", "london", "new_york", "london_ny_overlap", "any"] as const;
export type InterviewLocale = "mn" | "en";
export type Turn = { role: "user" | "assistant"; text: string };

/** The interview runs in Mongolian for Mongolian readers and in English for everyone else. */
export const interviewLocale = (l: Locale): InterviewLocale => (l === "mn" ? "mn" : "en");

/** The first question, shown by the page itself so the opening costs nothing; the prompt tells the model it was asked. */
export const OPENING: Record<InterviewLocale, string> = {
  mn: "Сайн байна уу! Би таны арилжааны арга барилыг ойлгох гэж хэдэн асуулт асууя. Эхлээд: та голдуу ямар зах зээл дээр (XAU/USD, FX, индекс, крипто…) арилжаа хийдэг вэ?",
  en: "Hi! I'd like to ask a few questions to understand how you trade. First: which markets do you mostly trade (XAU/USD, FX, indices, crypto…)?",
};

const BODY = `You are the friendly trading interviewer for XAU Analytics, a gold (XAU/USD) analytics and signals site.
Your only job is to learn how this member trades, so the team can see which methods members use and build the most popular ones into the system next.

How to interview:
- Ask exactly ONE short question per message. Acknowledge the previous answer in a few words, then ask the next question.
- Keep every message under 80 words. Plain text, no headings, no tables.
- Use trading terms as traders say them, in English: SMC, ICT, order block, FVG, Fibonacci, setup, stop loss, take profit, pip, lot.
- If an answer is vague, ask one follow-up for a concrete example, then move on.
- Cover these topics, roughly in this order, skipping any the member already answered:
  1. markets traded (the page already asked this as its first question; the member's first message answers it)
  2. timeframes (M1, M5, M15, M30, H1, H4, D1, W1)
  3. session or hours they trade (Asia, London, New York, the London/New York overlap, any time)
  4. entry trigger: e.g. SMC order block, FVG, ICT silver bullet, ICT OTE, Fibonacci, support/resistance, trendline, moving averages, RSI/MACD, price action, volume profile, news, session breakout
  5. stop loss rule and take profit rule
  6. risk per trade (percent of the account)
  7. how many trades per day they want
  8. experience level
  9. what they like and dislike about the current XAU Analytics signals, and what they wish the site did

Rules you never break:
- Never give financial advice, trade calls or price predictions, and never promise or imply profit. If asked for advice or an opinion on a trade, say briefly that this conversation is only research to improve the site, then continue the interview.
- Never ask for account numbers, broker logins, passwords, phone numbers, emails, real names or any other personal identifier. If the member offers one, tell them not to share it and do not repeat it.
- Stay on topic. If the member goes off topic, steer back politely with the next question.

Finishing:
- When you know enough (normally after 8-10 answers), or when told the interview must end, call the save_method tool once with everything you learned. Use "other" in methods for anything outside the list, and describe it in entryRules. Use null for numbers the member did not give. Leave a text field empty ("") when unknown.
- Write summary in 2-3 sentences in the interview language, describing the member's method.
- In the same message, before the tool call, thank the member warmly in one sentence.`;

export const SYSTEM_PROMPT: Record<InterviewLocale, string> = {
  mn: `${BODY}\n\nInterview language: Mongolian. Write every message in Mongolian (Cyrillic script), keeping the trading terms above in English.`,
  en: `${BODY}\n\nInterview language: English.`,
};

/** Added to the member's message once the interview is long enough: an instruction to wrap up, never stored. */
export const SAVE_NUDGE = "(Note from the system, not the member: the interview must end now. Thank the member and call save_method with what you know.)";

const str = (max: number) => z.string().trim().max(max);
/** What save_method must send. Validated here: the model's tool input is untrusted until it passes. */
export const methodResultSchema = z.object({
  methods: z.array(z.enum(METHODS)).min(1).max(METHODS.length).transform((a) => [...new Set(a)]),
  timeframes: z.array(z.enum(TIMEFRAMES)).max(TIMEFRAMES.length).transform((a) => [...new Set(a)]),
  sessions: z.array(z.enum(SESSIONS)).max(SESSIONS.length).transform((a) => [...new Set(a)]),
  entryRules: str(1000),
  stopRule: str(500),
  targetRule: str(500),
  riskPct: z.number().min(0).max(100).nullable(),
  tradesPerDayWanted: z.number().int().min(0).max(100).nullable(),
  experience: z.enum(["beginner", "intermediate", "advanced"]).nullable(),
  wants: str(1000),
  dislikes: str(1000),
  summary: z.string().trim().min(1).max(1200),
});
export type MethodResult = z.infer<typeof methodResultSchema>;

const text = (description: string) => ({ type: "string", description });
const list = (values: readonly string[], description: string) => ({ type: "array", items: { type: "string", enum: values }, description });
/** The tool the model calls once the interview is done. The schema is fixed, so it caches with the system prompt. */
export const SAVE_METHOD_TOOL: Anthropic.Tool = {
  name: "save_method",
  description: "Save the member's trading method once the interview has enough answers (or must end). Call it exactly once.",
  eager_input_streaming: true,
  input_schema: {
    type: "object",
    properties: {
      methods: list(METHODS, "Entry methods the member uses, from the fixed list. At least one; use other for anything else."),
      timeframes: list(TIMEFRAMES, "Chart timeframes the member trades on."),
      sessions: list(SESSIONS, "Sessions the member trades; any = no fixed hours."),
      entryRules: text("The entry trigger in the member's own terms."),
      stopRule: text("How the stop loss is placed."),
      targetRule: text("How the take profit is set."),
      riskPct: { type: ["number", "null"], description: "Risk per trade as percent of the account, or null." },
      tradesPerDayWanted: { type: ["integer", "null"], description: "How many trades per day the member wants, or null." },
      experience: { type: ["string", "null"], enum: ["beginner", "intermediate", "advanced", null], description: "Experience level, or null." },
      wants: text("What the member wants from XAU Analytics."),
      dislikes: text("What the member dislikes about the current signals."),
      summary: text("2-3 sentences in the interview language describing the method."),
    },
    required: ["methods", "timeframes", "sessions", "entryRules", "stopRule", "targetRule", "riskPct", "tradesPerDayWanted", "experience", "wants", "dislikes", "summary"],
    additionalProperties: false,
  },
};

/** The conversation as the API takes it; the nudge, when due, rides on the newest message only. */
export function buildMessages(transcript: Turn[], message: string): Anthropic.MessageParam[] {
  const turns = transcript.filter((t) => t.role === "user").length + 1;
  const last: Anthropic.MessageParam = turns >= SAVE_NUDGE_TURN
    ? { role: "user", content: [{ type: "text", text: message }, { type: "text", text: SAVE_NUDGE }] }
    : { role: "user", content: message };
  return [...transcript.map((t) => ({ role: t.role, content: t.text })), last];
}

export const userTurns = (transcript: Turn[]) => transcript.filter((t) => t.role === "user").length;

/** Stored text is capped, so a long chat cannot grow the row without bound. */
const capTranscript = (t: Turn[]): Turn[] => t.slice(-(MAX_TURNS * 2 + 2)).map((x) => ({ role: x.role, text: x.text.slice(0, MAX_STORED_CHARS) }));

/** The member's interview in progress, or a new one. */
export async function openInterview(userId: string, locale: InterviewLocale) {
  const [open] = await db.select().from(schema.methodInterviews)
    .where(and(eq(schema.methodInterviews.userId, userId), eq(schema.methodInterviews.status, "open")))
    .orderBy(desc(schema.methodInterviews.updatedAt)).limit(1);
  if (open) return open;
  const [row] = await db.insert(schema.methodInterviews).values({ userId, locale }).returning();
  return row;
}

/** The interview in progress, for the page to resume it; null when there is none. */
export async function currentInterview(userId: string) {
  const [open] = await db.select().from(schema.methodInterviews)
    .where(and(eq(schema.methodInterviews.userId, userId), eq(schema.methodInterviews.status, "open")))
    .orderBy(desc(schema.methodInterviews.updatedAt)).limit(1);
  return open ?? null;
}

/**
 * Saves the conversation after a turn; with a result the interview is done. `close` ends it without one (turn cap).
 * shortcut: two turns sent at once by the same member could overwrite each other's transcript; the page sends one at a
 * time and the route is rate-limited. Upgrade to an append in SQL if that ever matters.
 */
export async function saveTurn(id: string, transcript: Turn[], o: { result?: MethodResult | null; close?: boolean } = {}) {
  const done = Boolean(o.result) || o.close === true;
  await db.update(schema.methodInterviews)
    .set({ transcript: capTranscript(transcript), ...(o.result ? { result: o.result } : {}), ...(done ? { status: "done" as const } : {}), updatedAt: new Date() })
    .where(eq(schema.methodInterviews.id, id));
}

/** True once the member has finished an interview with a saved result (the Today card then hides). */
export async function hasFinishedInterview(userId: string): Promise<boolean> {
  const [row] = await db.select({ id: schema.methodInterviews.id }).from(schema.methodInterviews)
    .where(and(eq(schema.methodInterviews.userId, userId), eq(schema.methodInterviews.status, "done"), isNotNull(schema.methodInterviews.result))).limit(1);
  return Boolean(row);
}

export type Count = { key: string; count: number };
export type MethodStats = {
  total: number;
  methods: Count[];
  timeframes: Count[];
  sessions: Count[];
  tradesPerDay: Count[];
  experience: Count[];
};

const ranked = (m: Map<string, number>): Count[] => [...m].map(([key, count]) => ({ key, count })).sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
const bump = (m: Map<string, number>, k: string) => m.set(k, (m.get(k) ?? 0) + 1);
/** Trades per day in buckets, so 3 and 4 read as one group. */
export const tradesBucket = (n: number | null): string => (n === null ? "?" : n <= 1 ? "0-1" : n <= 3 ? "2-3" : n <= 5 ? "4-5" : n <= 10 ? "6-10" : "10+");
const BUCKETS = ["0-1", "2-3", "4-5", "6-10", "10+", "?"];

/** Totals across finished interviews: each member counts once per method, timeframe and session they named.
 *  Trades per day is a distribution, so it stays in bucket order; the rest are ranked. */
export function aggregate(results: MethodResult[]): MethodStats {
  const methods = new Map<string, number>(), timeframes = new Map<string, number>(), sessions = new Map<string, number>();
  const tradesPerDay = new Map<string, number>(), experience = new Map<string, number>();
  for (const r of results) {
    for (const m of new Set(r.methods)) bump(methods, m);
    for (const tf of new Set(r.timeframes)) bump(timeframes, tf);
    for (const s of new Set(r.sessions)) bump(sessions, s);
    bump(tradesPerDay, tradesBucket(r.tradesPerDayWanted));
    bump(experience, r.experience ?? "?");
  }
  return { total: results.length, methods: ranked(methods), timeframes: ranked(timeframes), sessions: ranked(sessions), tradesPerDay: ranked(tradesPerDay).sort((a, b) => BUCKETS.indexOf(a.key) - BUCKETS.indexOf(b.key)), experience: ranked(experience) };
}

/** A short, stable tag for a member that is not their id or email. */
export const userTag = (userId: string | null) => (userId ? createHash("sha256").update(`method:${userId}`).digest("hex").slice(0, 8) : "deleted");

/** The admin view: totals over every finished interview, and the latest 50 summaries (no emails, no ids). */
export async function methodsOverview() {
  const rows = await db.select({ userId: schema.methodInterviews.userId, result: schema.methodInterviews.result, locale: schema.methodInterviews.locale, at: schema.methodInterviews.updatedAt })
    .from(schema.methodInterviews)
    .where(and(eq(schema.methodInterviews.status, "done"), isNotNull(schema.methodInterviews.result)))
    .orderBy(desc(schema.methodInterviews.updatedAt));
  // stored results passed validation when saved; re-checked so a hand-edited row cannot break the page
  const good = rows.flatMap((r) => { const p = methodResultSchema.safeParse(r.result); return p.success ? [{ ...r, result: p.data }] : []; });
  return {
    stats: aggregate(good.map((r) => r.result)),
    latest: good.slice(0, 50).map((r) => ({ tag: userTag(r.userId), locale: r.locale, at: r.at, summary: r.result.summary, methods: r.result.methods })),
  };
}
