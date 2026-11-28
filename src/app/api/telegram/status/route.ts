import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { pendingTelegram } from "@/lib/telegram";

export const dynamic = "force-dynamic";

/** Whether the signed-in user's Telegram chat is linked, or waiting to be confirmed: the card asks this while it waits for Start. */
export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const linked = !!user.telegramChatId;
  return NextResponse.json({ linked, pending: !linked && !!pendingTelegram(user, new Date()) }, { headers: { "cache-control": "no-store" } });
}
