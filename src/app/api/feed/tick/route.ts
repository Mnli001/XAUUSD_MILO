import { NextResponse } from "next/server";
import { recordTick } from "@/lib/feed";
import { z } from "zod";
import { feedTokenOf, isFeedToken } from "@/lib/feedAuth";

export const dynamic = "force-dynamic";

const tickSchema = z.object({
  symbol: z.string().min(1).max(20),
  bid: z.number().positive(),
  ask: z.number().positive(),
  server: z.string().max(100).optional().nullable(),
  spread: z.number().optional().nullable(),
});

/**
 * Dedicated ultra-fast endpoint for the MT5 Live Price Bridge (XauFeed).
 * Broadcasts live gold bid/ask from an Amazon/VPS MT5 instance to the entire website in real-time.
 */
export async function POST(req: Request) {
  const token = feedTokenOf(req);
  if (!token) {
    return NextResponse.json({ error: "Missing authentication token" }, { status: 401 });
  }

  if (!(await isFeedToken(token))) {
    return NextResponse.json({ error: "Unauthorized: Admin feed token required" }, { status: 403 });
  }

  let body: unknown = null;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const parsed = tickSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid tick data format", details: parsed.error.format() }, { status: 400 });
  }

  const now = new Date();
  const kept = await recordTick(parsed.data, now);
  if (!kept) {
    return NextResponse.json({ error: "Tick rejected: must be valid gold symbol (XAU/GOLD) and realistic bid/ask" }, { status: 422 });
  }

  return NextResponse.json({
    ok: true,
    symbol: parsed.data.symbol,
    bid: parsed.data.bid,
    ask: parsed.data.ask,
    now: now.getTime(),
  }, {
    headers: { "cache-control": "no-store" }
  });
}
