import { and, eq, gte, inArray, lt, max } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "./db";
import { CHART_TF_MS } from "./chartTf";
import { isGold } from "./feed";
import { SYMBOL, STORED_TFS, recomputeSnapshot, upsertCandles, type StoredTf } from "./ingest/prices";
import { runTelegramJobs } from "./signals";

/**
 * Closed candles from the MT5 feed robot (XauFeed, POST /api/feed/candles): the only source of every candle the
 * site keeps. The robot sends UTC bar times; the server answers with the newest stored bar per timeframe, so the
 * robot knows where to resume.
 */
export const MAX_ITEMS = 20_000;
export const MAX_BODY_BYTES = 2 * 1024 * 1024;
/** M1 and M5 serve the chart only, so a few months are kept. */
export const RETENTION_DAYS: Partial<Record<StoredTf, number>> = { "1min": 45, "5min": 180 };
/** A new 15-minute bar closed within this long counts as live and sets off the signal jobs. */
const LIVE_BAR_MS = 30 * 6e4;
const DAY = 864e5;

const price = z.number().min(100).max(100_000);
const bar = z.tuple([z.number().int().min(946_684_800), price, price, price, price]) // from 2000-01-01
  .refine(([, o, h, l, c]) => h >= Math.max(o, c) && l <= Math.min(o, c), "high must be ≥ open/close and low ≤ open/close");

export const feedCandlesSchema = z.object({
  symbol: z.string().min(1).max(20).refine(isGold, "not a gold symbol"),
  serverOffsetSec: z.number().int().min(-14 * 3600).max(14 * 3600),
  bars: z.array(z.object({ tf: z.enum(STORED_TFS as [StoredTf, ...StoredTf[]]), items: z.array(bar) })).max(STORED_TFS.length * 2),
}).refine((b) => b.bars.reduce((n, g) => n + g.items.length, 0) <= MAX_ITEMS, `at most ${MAX_ITEMS} bars per call`);
export type FeedCandles = z.infer<typeof feedCandlesSchema>;

export type Latest = Record<StoredTf, number | null>;

/** The newest stored bar per timeframe, in unix seconds (UTC), null where none is stored. */
export async function latestBars(): Promise<Latest> {
  const rows = await db.select({ tf: schema.candles.timeframe, at: max(schema.candles.time) }).from(schema.candles)
    .where(and(eq(schema.candles.symbol, SYMBOL), inArray(schema.candles.timeframe, STORED_TFS))).groupBy(schema.candles.timeframe);
  const out = Object.fromEntries(STORED_TFS.map((tf) => [tf, null])) as Latest;
  for (const r of rows) if (r.at) out[r.tf as StoredTf] = Math.floor(new Date(r.at).getTime() / 1000);
  return out;
}

/**
 * Stores the robot's bars (weekend-gap bars dropped, as for every candle) and trims M1/M5 to their retention.
 * H4 and D1 bars open on the broker's clock, which need not match the UTC hours older rows were stored on, so for
 * those the stored rows from the first bar sent to two bars past the last are replaced rather than merged.
 * Bars in the future are left out. Returns how many were stored per timeframe and whether a new live 15-minute
 * bar arrived (the caller then runs afterNewBar).
 */
export async function storeFeedCandles(body: FeedCandles, now: Date): Promise<{ stored: Partial<Record<StoredTf, number>>; newBar: boolean }> {
  const before = await latestBars();
  const stored: Partial<Record<StoredTf, number>> = {};
  for (const { tf, items } of body.bars) {
    const step = CHART_TF_MS[tf];
    const candles = items
      .map(([t, open, high, low, close]) => ({ time: new Date(t * 1000), open, high, low, close }))
      .filter((c) => c.time.getTime() + step <= now.getTime() + 60_000) // closed bars only (a minute's clock slack)
      .sort((a, b) => a.time.getTime() - b.time.getTime());
    if (!candles.length) continue;
    if (tf === "4h" || tf === "1day") {
      const from = candles[0].time, to = new Date(candles.at(-1)!.time.getTime() + 2 * step);
      await db.delete(schema.candles).where(and(eq(schema.candles.symbol, SYMBOL), eq(schema.candles.timeframe, tf), gte(schema.candles.time, from), lt(schema.candles.time, to)));
    }
    stored[tf] = (stored[tf] ?? 0) + (await upsertCandles(SYMBOL, tf, candles));
  }
  for (const [tf, days] of Object.entries(RETENTION_DAYS) as [StoredTf, number][]) {
    if (stored[tf]) await db.delete(schema.candles).where(and(eq(schema.candles.symbol, SYMBOL), eq(schema.candles.timeframe, tf), lt(schema.candles.time, new Date(now.getTime() - days * DAY))));
  }
  const newest = (await latestBars())["15min"];
  const newBar = !!stored["15min"] && newest !== null && newest !== before["15min"] && newest * 1000 + CHART_TF_MS["15min"] >= now.getTime() - LIVE_BAR_MS;
  return { stored, newBar };
}

let following: Promise<void> | null = null;
/**
 * What the price job did after fresh candles: the snapshot (bias, levels, hourly table) is recomputed and the signal
 * jobs run, so a setup completed by the bar that just closed is sent at once. One run at a time; the scheduler's
 * 15-minute job runs the same signal jobs again as a backstop (each signal is recorded once).
 */
export function afterNewBar(now: Date): Promise<void> {
  following ??= (async () => {
    try {
      await recomputeSnapshot(SYMBOL, now);
      const { signals } = await runTelegramJobs(now, true);
      if (signals) console.log(`[feed] ${signals} new signal(s) on the bar that just closed`);
    } catch (e) {
      console.error("[feed] after new bar failed", e);
    } finally {
      following = null;
    }
  })();
  return following;
}
