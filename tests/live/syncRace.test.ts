import { vi } from "vitest";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { ROBOT_FILE_VERSION } from "@/lib/bot/live";
import { resetDb } from "../helpers/db";
import { makeUser } from "../helpers/users";

// Runs `between` after the sync has read the bot row and before it writes it back (applyRisk is called in between).
const hook = vi.hoisted(() => ({ between: null as null | (() => Promise<void>) }));
vi.mock("@/lib/risk", async (orig) => {
  const real = await orig<typeof import("@/lib/risk")>();
  return { ...real, applyRisk: async (...a: Parameters<typeof real.applyRisk>) => { const f = hook.between; hook.between = null; if (f) await f(); return real.applyRisk(...a); } };
});

import { getLive, handleSync, rotateToken, startBot, stopBot } from "@/lib/bot/liveDb";

const now = new Date("2026-11-23T10:00:00Z");
const report = () => ({
  account: { login: "51234567", mode: "DEMO", balance: 10000, equity: 10000, currency: "USD" },
  symbol: "XAUUSD", bid: 4100.1, ask: 4100.4, signal: "NONE", reason: "", runPnl: 0, version: ROBOT_FILE_VERSION,
  positions: [{ ticket: "11", side: "BUY", lots: 0.05, openPrice: 4099, sl: 4095, tp: 4107, profit: 1 }], deals: [], finished: "",
});

test("a Stop pressed while a report is being answered is not overwritten by it", async () => {
  await resetDb();
  const u = await makeUser("race@x.mn");
  await db.execute(sql`UPDATE users SET access_until = ${new Date("2027-06-01T00:00:00Z")} WHERE id = ${u.id}`);
  const token = await rotateToken(u.id);
  await startBot(u.id, now);
  await handleSync(token, report(), now);
  hook.between = () => stopBot(u.id, "MANUAL", now);
  await handleSync(token, report(), new Date(now.getTime() + 1000)); // read RUNNING, would write RUNNING back
  expect(await getLive(u.id)).toMatchObject({ state: "STOPPED", closeAll: true, stopReason: "MANUAL" });
  expect(await handleSync(token, report(), new Date(now.getTime() + 2000))).toMatchObject({ state: "STOPPED", closeAll: true });
});
