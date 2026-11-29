import { and, desc, eq, lt, sql } from "drizzle-orm";
import { db, schema } from "../db";
import { type Candle, type Timeframe, TIMEFRAMES, atr } from "../analysis/indicators";
import { timeframeScore, combineBias } from "../analysis/bias";
import { pivots } from "../analysis/levels";
import { hourlyTable } from "../analysis/hourly";
import { CHART_TF_MS } from "../chartTf";

export const SYMBOL = "XAUUSD";
/** The timeframes kept in the candles table: the analysis ones plus M1 and M5 for the chart. */
export type StoredTf = Timeframe | "1min" | "5min";
export const STORED_TFS: StoredTf[] = ["1min", "5min", "15min", "1h", "4h", "1day"];
const LOAD_LIMIT: Record<Timeframe, number> = { "15min": 400, "1h": 5000, "4h": 400, "1day": 400 };

export async function loadCandles(symbol: string, tf: StoredTf, limit: number, before?: Date): Promise<Candle[]> {
  const rows = await db
    .select()
    .from(schema.candles)
    .where(and(eq(schema.candles.symbol, symbol), eq(schema.candles.timeframe, tf), before ? lt(schema.candles.time, before) : undefined))
    .orderBy(desc(schema.candles.time))
    .limit(limit);
  return rows.reverse().map(({ time, open, high, low, close }) => ({ time, open, high, low, close }));
}

/**
 * The candles that are final: those whose close time has passed. The MT5 feed robot (/api/feed/candles) sends
 * closed bars only, never the one still forming, so a stored bar is final once its time is up.
 */
export function finalCandles(candles: Candle[], tf: Timeframe, now: Date): Candle[] {
  const step = CHART_TF_MS[tf];
  return candles.filter((c) => c.time.getTime() + step <= now.getTime());
}

/**
 * True for a bar that lies wholly in the weekend close (Friday 22:00 → Sunday 22:00 UTC). Brokers' charts have no
 * bars then; a stale quote there would draw rows of flat candles.
 * shortcut: one fixed UTC window; in US summer the Friday 21:00 hour stays (one bar), fine unless it shows.
 */
export function inWeekendGap(time: Date, stepMs: number): boolean {
  const t = time.getTime(), day = 864e5;
  const fri = Math.floor(t / day) * day - ((time.getUTCDay() + 2) % 7) * day + 22 * 36e5; // Friday 22:00 of this week
  return t >= fri && t + stepMs <= fri + 2 * day;
}

export async function upsertCandles(symbol: string, tf: StoredTf, all: Candle[]): Promise<number> {
  const candles = all.filter((c) => !inWeekendGap(c.time, CHART_TF_MS[tf]));
  for (let i = 0; i < candles.length; i += 1000) {
    await db
      .insert(schema.candles)
      .values(candles.slice(i, i + 1000).map((c) => ({ ...c, symbol, timeframe: tf })))
      .onConflictDoUpdate({
        target: [schema.candles.symbol, schema.candles.timeframe, schema.candles.time],
        set: { open: sql`excluded.open`, high: sql`excluded.high`, low: sql`excluded.low`, close: sql`excluded.close` },
      });
  }
  return candles.length;
}

/** Recomputes bias, hourly table and levels from stored candles and stores one snapshot row. */
export async function recomputeSnapshot(symbol: string, now: Date): Promise<void> {
  const byTf = {} as Record<Timeframe, Candle[]>;
  for (const tf of TIMEFRAMES) byTf[tf] = await loadCandles(symbol, tf, LOAD_LIMIT[tf]);

  const perTimeframe = Object.fromEntries(TIMEFRAMES.map((tf) => [tf, timeframeScore(byTf[tf])])) as Record<Timeframe, number | null>;
  const bias = combineBias(perTimeframe);
  if (!bias) return;

  const dayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const closedDays = byTf["1day"].filter((c) => c.time < dayStart);
  const prev = closedDays.at(-1);
  const dayAtr = atr(closedDays);
  const levels = prev
    ? { ...pivots(prev), atr: Number.isNaN(dayAtr) ? null : dayAtr, prevHigh: prev.high, prevLow: prev.low, prevClose: prev.close }
    : null;

  await db.insert(schema.biasSnapshots).values({
    symbol,
    computedAt: now,
    total: bias.total,
    buyerPct: bias.buyerPct,
    label: bias.label,
    perTimeframe,
    levels,
    hourly: hourlyTable(byTf["1h"], now),
  });
  // keep a week of history
  await db.delete(schema.biasSnapshots).where(and(eq(schema.biasSnapshots.symbol, symbol), lt(schema.biasSnapshots.computedAt, new Date(now.getTime() - 7 * 864e5))));
}
