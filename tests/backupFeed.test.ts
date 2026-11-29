import { db, schema } from "@/lib/db";
import { recordTick, getQuote } from "@/lib/feed";
import { runBackupFeed } from "@/lib/backupFeed";
import { resetBackupCache } from "@/lib/data/backupPrice";
import { resetDb } from "./helpers/db";

beforeEach(async () => { await resetDb(); resetBackupCache(); });
const tue = new Date("2026-11-24T10:07:30Z");
const sat = new Date("2026-11-28T10:07:30Z");
const good = (at: Date) => async (url: string) =>
  url.includes("swissquote")
    ? new Response(JSON.stringify([{ topo: {}, spreadProfilePrices: [{ spreadProfile: "prime", bid: 4200.2, ask: 4200.5 }], ts: at.getTime() - 1000 }]), { status: 200 })
    : new Response("{}", { status: 500 });

test("with MT5 quiet on a trading day, the backup price is fetched and kept", async () => {
  expect(await runBackupFeed(tue, good(tue))).toBe("backup");
  expect(await getQuote(tue)).toMatchObject({ price: 4200.2, source: "backup", live: true });
});
test("nothing is fetched while MT5 is live or the market is closed", async () => {
  let calls = 0;
  const counting = async (url: string) => { calls++; return good(tue)(url); };
  await recordTick({ symbol: "XAUUSD", bid: 4201, ask: 4201.3 }, tue);
  expect(await runBackupFeed(tue, counting)).toBe("mt5");
  expect(await runBackupFeed(sat, counting)).toBe("closed");
  expect(calls).toBe(0);
});
test("when the backup has no price either, the feed is down and nothing is written", async () => {
  expect(await runBackupFeed(tue, async () => new Response("x", { status: 503 }))).toBe("down");
  expect(await db.select().from(schema.liveTicks)).toHaveLength(0);
});
