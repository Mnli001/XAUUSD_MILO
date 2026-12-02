import { beforeEach, expect, test, vi } from "vitest";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import type { User } from "@/lib/db/schema";
import { resetDb } from "./helpers/db";
import { makeUser } from "./helpers/users";
import { DEFAULT_RULES, getRiskRule, saveRiskRule } from "@/lib/risk";

let session: User | null = null;
vi.mock("@/lib/auth", () => ({ requireUser: async () => session, getSessionUser: async () => session }));
vi.mock("next/headers", () => ({ headers: async () => new Headers(), cookies: async () => ({ get: () => undefined, set: () => {} }) }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
import { saveRiskAction } from "@/lib/actions/risk";

const LOGIN = "51234567";
const form = (o: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };
const asTier = async (u: User, tier: "ROBOT" | "PRO") => {
  await db.update(schema.users).set({ tier, accessUntil: new Date(Date.now() + 10 * 864e5) }).where(eq(schema.users.id, u.id));
  session = (await db.select().from(schema.users).where(eq(schema.users.id, u.id)))[0];
};

beforeEach(async () => { await resetDb(); });

test("setting prop firm limits needs Pro", async () => {
  const u = await makeUser("a@x.mn");
  await asTier(u, "ROBOT");
  expect((await saveRiskAction({}, form({ login: LOGIN, accountSize: "10000" }))).error).toMatch(/Pro/);
});

test("a member who left Pro can still remove the limits set before, so a breach never locks their robot for good", async () => {
  const u = await makeUser("a@x.mn");
  await saveRiskRule(u.id, LOGIN, { ...DEFAULT_RULES, accountSize: 10_000, profitTarget: null, template: null, resetZone: "UTC" });
  await asTier(u, "ROBOT");
  expect((await saveRiskAction({}, form({ login: LOGIN, remove: "1" }))).ok).toBeTruthy();
  expect(await getRiskRule(u.id, LOGIN)).toBeNull();
});
