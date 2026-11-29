import { and, eq, isNotNull, sql } from "drizzle-orm";
import { db, schema } from "./db";
import { hasAccess } from "./access";
import type { User } from "./db/schema";

/**
 * The first steps for a new member, shown on Today until they are done: try a trade on a demo account, choose a plan,
 * then watch the bot trade the signals on that demo account (the demo bot comes with a plan).
 */
export type OnboardingState = { demoTraded: boolean; paid: boolean; botTried: boolean };
export type OnboardingStep = { id: "demo" | "plan" | "bot"; done: boolean; locked: boolean; href: string };

export function onboardingSteps(s: OnboardingState): OnboardingStep[] {
  return [
    { id: "demo", done: s.demoTraded, locked: false, href: "/demo" },
    { id: "plan", done: s.paid, locked: false, href: "/plans" },
    { id: "bot", done: s.botTried, locked: !s.paid, href: "/demo" },
  ];
}

export async function onboardingState(u: Pick<User, "id" | "role" | "accessUntil">, now: Date): Promise<OnboardingState> {
  const a = schema.demoAccounts, o = schema.demoOrders;
  const [traded] = await db.select({ x: sql<number>`1` }).from(o).innerJoin(a, eq(a.id, o.accountId))
    .where(and(eq(a.userId, u.id), eq(o.source, "MANUAL"))).limit(1);
  const [bot] = await db.select({ x: sql<number>`1` }).from(a).where(and(eq(a.userId, u.id), isNotNull(a.botStartedAt))).limit(1);
  return { demoTraded: !!traded, paid: hasAccess(u, now), botTried: !!bot };
}
