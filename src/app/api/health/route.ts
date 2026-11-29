import { NextResponse } from "next/server";
import { health } from "@/lib/monitor";

export const dynamic = "force-dynamic";

/**
 * For an outside uptime monitor (UptimeRobot and the like): 200 while the site, its database and its scheduler work,
 * 503 otherwise. Only states, no data. The scheduler beat is required where ENABLE_SCHEDULER=1 (or HEALTH_SCHEDULER=1).
 */
export async function GET() {
  const scheduler = process.env.ENABLE_SCHEDULER === "1" || process.env.HEALTH_SCHEDULER === "1";
  const h = await health(new Date(), { scheduler });
  return NextResponse.json(h, { status: h.ok ? 200 : 503, headers: { "cache-control": "no-store" } });
}
