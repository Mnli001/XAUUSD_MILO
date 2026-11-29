/**
 * A second source for the live gold price, used only while the owner's MT5 is not sending one (the computer is off or
 * offline). Two public feeds that need no key, tried in order:
 *  - Swissquote's public best-bid-offer feed: a broker's real bid and ask;
 *  - xaus.com spot: an indicative mid price, turned into bid and ask a typical spread apart.
 * Each answer is checked for freshness and sanity; a feed that is down, slow or odd gives no price, never a wrong one.
 */
export type BackupPrice = { bid: number; ask: number; at: Date };
export type BackupTick = { bid: number; ask: number; source: string };
type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;

/** An answer older than this is not called live (the market may be closed or the feed stuck). */
export const BACKUP_MAX_AGE_MS = 2 * 60_000;
/** The spread put around a mid price: about what the brokers in use quote on gold. */
export const BACKUP_SPREAD = 0.3;

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : NaN);
const sane = (bid: number, ask: number) => bid > 0 && ask >= bid && ask - bid <= bid * 0.01;
const fresh = (at: Date, now: Date) => Number.isFinite(at.getTime()) && now.getTime() - at.getTime() <= BACKUP_MAX_AGE_MS && at.getTime() <= now.getTime() + 60_000;

/** [{ topo, spreadProfilePrices: [{ spreadProfile, bid, ask }], ts }] — the freshest server, its tightest profile. */
export function parseSwissquote(body: unknown, now: Date): BackupPrice | null {
  if (!Array.isArray(body)) return null;
  let best: BackupPrice | null = null;
  for (const server of body) {
    const at = new Date(num((server as { ts?: unknown })?.ts));
    if (!fresh(at, now)) continue;
    const profiles = (server as { spreadProfilePrices?: unknown })?.spreadProfilePrices;
    if (!Array.isArray(profiles)) continue;
    for (const p of profiles) {
      const bid = num((p as { bid?: unknown })?.bid), ask = num((p as { ask?: unknown })?.ask);
      if (!sane(bid, ask)) continue;
      if (!best || at > best.at || (at.getTime() === best.at.getTime() && ask - bid < best.ask - best.bid)) best = { bid, ask, at };
    }
  }
  return best;
}

/** { spot_usd_oz, stale, price_as_of } — the mid price, half a typical spread either side. */
export function parseXaus(body: unknown, now: Date): BackupPrice | null {
  if (!body || typeof body !== "object") return null;
  const b = body as { spot_usd_oz?: unknown; stale?: unknown; price_as_of?: unknown; updated_at?: unknown };
  const mid = num(b.spot_usd_oz);
  if (b.stale === true || !(mid > 0)) return null;
  const at = new Date(String(b.price_as_of ?? b.updated_at ?? ""));
  if (!fresh(at, now)) return null;
  return { bid: mid - BACKUP_SPREAD / 2, ask: mid + BACKUP_SPREAD / 2, at };
}

/** `everyMs`: the least time between two calls to a source; in between, its last answer is used again. */
export const backupSources: { name: string; url: string; everyMs: number; parse: (body: unknown, now: Date) => BackupPrice | null }[] = [
  { name: "swissquote", url: "https://forex-data-feed.swissquote.com/public-quotes/bboquotes/instrument/XAU/USD", everyMs: 0, parse: parseSwissquote },
  { name: "xaus", url: "https://xaus.com/api/v1/spot?compact=1", everyMs: 60_000, parse: parseXaus }, // it asks to be cached a minute
];
const last = new Map<string, { at: number; price: BackupPrice | null }>();
export const resetBackupCache = () => last.clear();

/** The first good price from the sources, in order, or null when none gives one. Never throws. */
export async function fetchBackupTick(now: Date, fetcher: Fetcher = fetch): Promise<BackupTick | null> {
  for (const s of backupSources) {
    const hit = last.get(s.name);
    if (hit && now.getTime() - hit.at < s.everyMs) {
      if (hit.price) return { bid: hit.price.bid, ask: hit.price.ask, source: `backup:${s.name}` };
      continue;
    }
    try {
      const res = await fetcher(s.url, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(5000) });
      const p = res.ok ? s.parse(await res.json(), now) : null;
      last.set(s.name, { at: now.getTime(), price: p });
      if (p) return { bid: p.bid, ask: p.ask, source: `backup:${s.name}` };
    } catch { /* the next source */ }
  }
  return null;
}
