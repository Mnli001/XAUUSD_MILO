import type { Candle } from "./analysis/indicators";
import { loadCandles, SYMBOL } from "./ingest/prices";
import { CHART_TF_MS, SOURCE, aggregate, type ChartTf } from "./chartTf";

/**
 * Candles for the chart, any of M1…W1, all from the closed bars the MT5 feed robot stores (/api/feed/candles):
 * M1 M5 M15 H1 H4 D1 as stored, M30 and W1 built from stored M15 and D1. The browser keeps the newest bar moving
 * with the live price (withLive).
 */
export async function loadChartCandles(tf: ChartTf, limit: number): Promise<Candle[]> {
  const src = SOURCE[tf];
  if ("stored" in src) return loadCandles(SYMBOL, src.stored, limit);
  const ratio = Math.ceil(CHART_TF_MS[tf] / CHART_TF_MS[src.from]);
  return aggregate(await loadCandles(SYMBOL, src.from, Math.min(limit * ratio + ratio, 5000)), tf).slice(-limit);
}
