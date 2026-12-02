import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { can } from "@/lib/tiers";
import { getLiveView } from "@/lib/bot/liveDb";

export const dynamic = "force-dynamic";

/** The signed-in user's own bot. */
export async function GET(req: Request) {
  const user = await getSessionUser();
  const now = new Date();
  if (!user || !can(user, "robot", now)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const account = new URL(req.url).searchParams.get("account") ?? undefined;
  return NextResponse.json(await getLiveView(user.id, now, account));
}
