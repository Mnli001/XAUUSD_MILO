import "./i18n.server";
import { reason, type Reasoning } from "./analysis/reasoning";
import { getQuote, loadLiveCandles } from "./feed";
import type { Quote } from "./liveBar";
import type { Locale } from "./i18n";
import { translator } from "./i18n";

export type ReasoningView = { reasoning: Reasoning; quote: Quote; computedAt: number };

// Every open page asks for this every few seconds; the candles behind it are read once per window, and callers
// arriving while they are read share that read. No reading yet (null) and a failure are not kept.
const TTL_MS = process.env.NODE_ENV === "test" ? 0 : 4000;
const kept = new Map<Locale, { at: number; view: Promise<ReasoningView | null> }>();

/** The multi-method read of the market right now, on the live price when the feed is up. Null until candles exist. */
export function getReasoning(now: Date, locale: Locale): Promise<ReasoningView | null> {
  const hit = kept.get(locale);
  if (hit && now.getTime() - hit.at < TTL_MS) return hit.view;
  const mine = { at: now.getTime(), view: read(now, locale) };
  kept.set(locale, mine);
  const drop = () => { if (kept.get(locale) === mine) kept.delete(locale); };
  mine.view.then((v) => { if (!v) drop(); }, drop);
  return mine.view;
}

async function read(now: Date, locale: Locale): Promise<ReasoningView | null> {
  const quote = await getQuote(now);
  if (!quote) return null;
  const [m15, h1, h4, d1] = await Promise.all([loadLiveCandles("15min", 300, now), loadLiveCandles("1h", 300, now), loadLiveCandles("4h", 300, now), loadLiveCandles("1day", 60, now)]);
  return { reasoning: reason({ m15, h1, h4, d1, price: quote.price, now }, translator(locale)), quote, computedAt: now.getTime() };
}
