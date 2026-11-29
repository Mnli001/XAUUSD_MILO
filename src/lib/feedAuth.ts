import { eq } from "drizzle-orm";
import { db, schema } from "./db";
import { hashToken } from "./bot/live";
import { findUserById } from "./users";
import { feedToken, safeEqual } from "./cron";

/** The token an MT5 feed robot sends: X-Bot-Token, or Authorization: Bearer. */
export const feedTokenOf = (req: Request) =>
  req.headers.get("x-bot-token") ?? req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";

/**
 * Whether a feed robot's token is good: the feed's own shared secret (FEED_TOKEN; CRON_SECRET only while that is
 * unset), compared in constant time, or an admin's bot token.
 */
export async function isFeedToken(token: string): Promise<boolean> {
  if (!token) return false;
  const shared = feedToken();
  if (shared && safeEqual(token, shared)) return true;
  const [link] = await db.select().from(schema.botTokens).where(eq(schema.botTokens.tokenHash, hashToken(token)));
  if (!link) return false;
  const owner = await findUserById(link.userId);
  return owner?.role === "ADMIN";
}
