import { feedMode, recordBackupTick } from "./feed";
import { fetchBackupTick } from "./data/backupPrice";
import { marketOpen } from "./watch";

/** How often the backup price is fetched while MT5 is quiet: often enough for demo stops and the web bot. */
export const BACKUP_EVERY_MS = 5_000;

/**
 * One step of the backup feed: while the market is open and MT5 is not sending a price, a price from the backup
 * source is kept as the live one. Returns what the live price is now coming from ("closed" outside market hours).
 */
export async function runBackupFeed(now: Date, fetcher?: (url: string, init?: RequestInit) => Promise<Response>): Promise<"mt5" | "backup" | "down" | "closed"> {
  if (!marketOpen(now)) return "closed";
  if ((await feedMode(now)) === "mt5") return "mt5";
  const tick = await fetchBackupTick(now, fetcher);
  if (tick && (await recordBackupTick(tick, now))) return "backup";
  return feedMode(now); // MT5 may have come back meanwhile
}

let started = false;
/** Starts the backup feed in this process (with the scheduler). BACKUP_PRICE=off turns it off. */
export function startBackupFeed(): void {
  if (started || process.env.BACKUP_PRICE === "off") return;
  started = true;
  let busy = false;
  setInterval(() => {
    if (busy) return;
    busy = true;
    runBackupFeed(new Date()).catch((e) => { console.error("[backup feed]", e); void import("./monitor").then((m) => m.reportError(e, "backup feed")); }).finally(() => { busy = false; });
  }, BACKUP_EVERY_MS).unref?.();
  console.log("[backup feed] started");
}
