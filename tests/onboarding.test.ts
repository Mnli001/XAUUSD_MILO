import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { onboardingState, onboardingSteps } from "@/lib/onboarding";
import { openDemoAccount, placeDemoOrder } from "@/lib/demo/demo";
import { resetDb } from "./helpers/db";
import { makeUser } from "./helpers/users";

const now = new Date("2026-11-24T10:00:00Z");

test("three steps: a demo trade, a plan, then the bot on the demo account", () => {
  const fresh = onboardingSteps({ demoTraded: false, paid: false, botTried: false });
  expect(fresh.map((s) => s.id)).toEqual(["demo", "plan", "bot"]);
  expect(fresh.map((s) => s.done)).toEqual([false, false, false]);
  expect(fresh[2].locked).toBe(true); // the demo bot comes with a plan
  const paid = onboardingSteps({ demoTraded: true, paid: true, botTried: false });
  expect(paid.map((s) => s.done)).toEqual([true, true, false]);
  expect(paid[2].locked).toBe(false);
  expect(paid.find((s) => !s.done)?.id).toBe("bot");
});

describe("read from the account", () => {
  beforeEach(resetDb);
  test("a hand trade on a demo account and a started bot count; a bare account does not", async () => {
    const u = await makeUser("n@x.mn");
    expect(await onboardingState(u, now)).toEqual({ demoTraded: false, paid: false, botTried: false });
    const { account } = await openDemoAccount(u.id, { name: "A", balance: 10_000, leverage: 100, beginner: true }, now);
    expect((await onboardingState(u, now)).demoTraded).toBe(false);
    await placeDemoOrder(u.id, account!.id, { side: "BUY", type: "MARKET", lots: 0.1 }, { bid: 4000, ask: 4000.3 }, now);
    expect((await onboardingState(u, now)).demoTraded).toBe(true);
    await db.execute(sql`UPDATE demo_accounts SET bot_started_at = now() WHERE id = ${account!.id}`);
    await db.execute(sql`UPDATE users SET access_until = '2027-01-01' WHERE id = ${u.id}`);
    const again = { ...u, accessUntil: new Date("2027-01-01") };
    expect(await onboardingState(again, now)).toEqual({ demoTraded: true, paid: true, botTried: true });
  });
});
