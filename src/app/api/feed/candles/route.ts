import { NextResponse } from "next/server";
import { feedTokenOf, isFeedToken } from "@/lib/feedAuth";
import { MAX_BODY_BYTES, afterNewBar, feedCandlesSchema, latestBars, storeFeedCandles } from "@/lib/feedCandles";

export const dynamic = "force-dynamic";

const NO_STORE = { "cache-control": "no-store" };

async function denied(req: Request): Promise<NextResponse | null> {
  const token = feedTokenOf(req);
  if (!token) return NextResponse.json({ error: "Missing authentication token" }, { status: 401 });
  return (await isFeedToken(token)) ? null : NextResponse.json({ error: "Unauthorized: feed token required" }, { status: 403 });
}

/** Where the feed robot should resume: the newest stored bar per timeframe (unix seconds, UTC), null if none. */
export async function GET(req: Request) {
  const no = await denied(req);
  if (no) return no;
  return NextResponse.json({ latest: await latestBars() }, { headers: NO_STORE });
}

/**
 * Closed candles from the MT5 feed robot (XauFeed):
 * { symbol, serverOffsetSec, bars: [{ tf: "1min"|"5min"|"15min"|"1h"|"4h"|"1day", items: [[unixUtcSec, o, h, l, c], …] }] }
 * Answers { latest, stored } with latest as in GET.
 */
export async function POST(req: Request) {
  const no = await denied(req);
  if (no) return no;
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) return NextResponse.json({ error: "Body too large" }, { status: 413 });
  const text = await req.text();
  if (text.length > MAX_BODY_BYTES) return NextResponse.json({ error: "Body too large" }, { status: 413 });
  let body: unknown;
  try { body = JSON.parse(text); } catch { return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 }); }
  const parsed = feedCandlesSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid candles", details: parsed.error.issues.slice(0, 5) }, { status: 400 });

  const now = new Date();
  const { stored, newBar } = await storeFeedCandles(parsed.data, now);
  if (newBar) {
    // the robot is not kept waiting for Telegram; tests wait so they can see the result
    const work = afterNewBar(now);
    if (process.env.NODE_ENV === "test") await work;
  }
  return NextResponse.json({ latest: await latestBars(), stored }, { headers: NO_STORE });
}
