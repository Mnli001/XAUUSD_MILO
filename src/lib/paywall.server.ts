import type { User } from "./db/schema";
import { FEATURE_TIER, can, tierOf, type Feature } from "./tiers";
import { wireConfig } from "./wire";
import { siteUrl } from "./telegram";
import { siteAdminContact } from "./contact";

/**
 * What a page needs to decide what to hide and whether the plans can be bought yet. `paid`: this user may use the
 * page's feature now (Signal's by default); `need`: the lowest tier that opens it; `tier`: the user's tier now.
 */
export function paywallFor(user: User, now = new Date(), feature: Feature = "signals") {
  return {
    paid: can(user, feature, now), need: FEATURE_TIER[feature], tier: tierOf(user, now),
    payOn: !!wireConfig(process.env) && !!siteUrl(), contact: siteAdminContact(),
  };
}
