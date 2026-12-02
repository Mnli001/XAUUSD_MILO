import type { Timeframe } from "./analysis/indicators";
import { CHART_TF_MS, type ChartTf } from "./chartTf";

/** The parts of the live feed that hold no database access, so the browser can use them too. */
export const TF_MS: Record<Timeframe, number> = { "15min": 15 * 6e4, "1h": 36e5, "4h": 4 * 36e5, "1day": 864e5 };

/** What every page is given: the newest price, where it came from, and whether it is moving right now. */
export type Quote = { price: number; bid: number | null; ask: number | null; at: number; live: boolean; source: "mt5" | "backup" | "candles" };

/**
 * Stored candles with a newer price folded in: the bar still forming is stretched to the price, or a
 * new bar is opened when the price belongs to a later one. The stored candles are not changed.
 */
export function withLive<C extends { time: Date | number; open: number; high: number; low: number; close: number }>(candles: C[], tf: Timeframe | ChartTf, price: number, at: number): C[] {
  const last = candles.at(-1);
  if (!last || !(price > 0)) return candles;
  const lastMs = typeof last.time === "number" ? last.time : last.time.getTime();
  if (at < lastMs) return candles;
  const step = CHART_TF_MS[tf];
  if (at < lastMs + step) {
    return [...candles.slice(0, -1), { ...last, high: Math.max(last.high, price), low: Math.min(last.low, price), close: price }];
  }
  // on the stored bars' own grid: broker H4 and D1 bars open on the broker's clock, not on UTC boundaries
  const openMs = lastMs + Math.floor((at - lastMs) / step) * step;
  const time = (typeof last.time === "number" ? openMs : new Date(openMs)) as C["time"];
  return [...candles, { ...last, time, open: price, high: price, low: price, close: price }];
}

const msOf = (t: Date | number) => (typeof t === "number" ? t : t.getTime());

/**
 * Whether the bar the page shows last has closed by `at`: the server then holds it (and any bars after it) as
 * closed candles, so an open chart fetches them rather than building the next bars from the prices it happened to
 * see — a hidden tab or a sleeping computer sees none, and the chart would jump straight to the current bar.
 */
export function barClosedSince(rows: readonly { time: Date | number }[], tf: Timeframe | ChartTf, at: number): boolean {
  const last = rows.at(-1);
  return !!last && at >= msOf(last.time) + CHART_TF_MS[tf];
}

/** Freshly fetched stored candles, then the page's own bars newer than the newest stored one (not stored yet). */
export function mergeRows<C extends { time: Date | number }>(server: C[], local: C[]): C[] {
  const newest = server.at(-1);
  if (!newest) return local;
  const cut = msOf(newest.time);
  return [...server, ...local.filter((r) => msOf(r.time) > cut)];
}
