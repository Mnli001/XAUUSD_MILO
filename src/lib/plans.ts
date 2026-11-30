import { isTier, type Tier } from "./tiers";

/** What a plan costs and how long it opens the site. One plan per tier, all monthly. Amounts in tögrög. */
export type PlanId = Tier;

export const PLANS: Record<PlanId, { name: string; days: number; amount: number }> = {
  SIGNAL: { name: "Signal", days: 30, amount: 30000 },
  ROBOT: { name: "Robot", days: 30, amount: 50000 },
  PRO: { name: "Pro", days: 30, amount: 90000 },
};
export const PLAN_IDS = Object.keys(PLANS) as PlanId[];

export const isPlanId = (v: unknown): v is PlanId => isTier(v);

/** Plans sold before the tiers (Plus 1 month, Pro 6 months, Max 1 year) all opened everything. */
const LEGACY_NAMES: Record<string, string> = { PLUS: "Plus", MAX: "Max" };

/** A payment's plan name, old plans included. */
export const planName = (plan: string) => (isPlanId(plan) ? PLANS[plan].name : LEGACY_NAMES[plan] ?? plan);

/** The tier a payment for this plan opens: its own, or Pro for a plan from before the tiers. */
export const tierForPlan = (plan: string): Tier => (isPlanId(plan) ? plan : "PRO");

const DAY = 864e5;

/** The new end of access: `days` added to whichever is later, now or the current end, so renewing early loses nothing. */
export function extendAccess(current: Date | null, now: Date, days: number): Date {
  const base = current && current.getTime() > now.getTime() ? current : now;
  return new Date(base.getTime() + days * DAY);
}

/**
 * What buying `tier` for `days` makes of the current access. The same tier (or none, or ended) works like extendAccess.
 * A different tier keeps the money already paid: the time left is turned into the new tier's time by price
 * (time left × old price / new price), and the new days go on top. Access with no tier written counts as Pro.
 */
export function applyPlan(current: { tier: string | null; until: Date | null }, now: Date, tier: Tier, days: number): { tier: Tier; until: Date } {
  const left = current.until ? current.until.getTime() - now.getTime() : 0;
  if (left <= 0) return { tier, until: new Date(now.getTime() + days * DAY) };
  const had = isTier(current.tier) ? current.tier : "PRO";
  const credit = had === tier ? left : Math.round((left * PLANS[had].amount) / PLANS[tier].amount);
  return { tier, until: new Date(now.getTime() + credit + days * DAY) };
}

/** "50,000₮" */
export const tugrik = (amount: number) => `${amount.toLocaleString("en-US")}₮`;
