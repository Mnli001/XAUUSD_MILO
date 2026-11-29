import { BACKUP_MAX_AGE_MS, BACKUP_SPREAD, backupSources, fetchBackupTick, parseSwissquote, parseXaus, resetBackupCache } from "@/lib/data/backupPrice";

beforeEach(resetBackupCache);

const now = new Date("2026-11-24T10:07:30Z");
const sq = (ts: number, profiles: { spreadProfile: string; bid: number; ask: number }[]) => [{ topo: { platform: "SwissquoteLtd", server: "Feeder-1" }, spreadProfilePrices: profiles, ts }];

test("Swissquote: the tightest spread profile, while its time is recent", () => {
  const body = sq(now.getTime() - 3000, [
    { spreadProfile: "standard", bid: 4200.0, ask: 4200.6 },
    { spreadProfile: "prime", bid: 4200.2, ask: 4200.45 },
  ]);
  expect(parseSwissquote(body, now)).toEqual({ bid: 4200.2, ask: 4200.45, at: new Date(now.getTime() - 3000) });
});

test("Swissquote: an old, empty, crossed or broken answer is no price", () => {
  expect(parseSwissquote(sq(now.getTime() - BACKUP_MAX_AGE_MS - 1, [{ spreadProfile: "prime", bid: 4200, ask: 4200.3 }]), now)).toBeNull();
  expect(parseSwissquote([], now)).toBeNull();
  expect(parseSwissquote(sq(now.getTime(), [{ spreadProfile: "prime", bid: 4200, ask: 4199 }]), now)).toBeNull();
  expect(parseSwissquote(sq(now.getTime(), [{ spreadProfile: "prime", bid: 4200, ask: 4400 }]), now)).toBeNull(); // 5% spread
  expect(parseSwissquote({ error: "x" }, now)).toBeNull();
  expect(parseSwissquote(null, now)).toBeNull();
});

test("Swissquote: the freshest of several servers wins", () => {
  const body = [
    ...sq(now.getTime() - 50_000, [{ spreadProfile: "prime", bid: 4190, ask: 4190.3 }]),
    ...sq(now.getTime() - 1000, [{ spreadProfile: "prime", bid: 4201, ask: 4201.3 }]),
  ];
  expect(parseSwissquote(body, now)?.bid).toBe(4201);
});

test("xaus: a mid price becomes bid and ask a typical spread apart; stale answers are refused", () => {
  const body = { xau: { price: 4200.5, currency: "USD", unit: "troy_oz" }, spot_usd_oz: 4200.5, stale: false, price_as_of: new Date(now.getTime() - 20_000).toISOString(), updated_at: now.toISOString() };
  const p = parseXaus(body, now)!;
  expect(p.ask - p.bid).toBeCloseTo(BACKUP_SPREAD, 6);
  expect((p.bid + p.ask) / 2).toBeCloseTo(4200.5, 6);
  expect(p.at).toEqual(new Date(now.getTime() - 20_000));
  expect(parseXaus({ ...body, stale: true }, now)).toBeNull();
  expect(parseXaus({ ...body, price_as_of: new Date(now.getTime() - BACKUP_MAX_AGE_MS - 1).toISOString() }, now)).toBeNull();
  expect(parseXaus({ ...body, spot_usd_oz: 0 }, now)).toBeNull();
  expect(parseXaus("nope", now)).toBeNull();
});

test("the sources are tried in order and the first good price is used", async () => {
  const calls: string[] = [];
  const fetcher = async (url: string) => {
    calls.push(url);
    if (url.includes("swissquote")) return new Response("busy", { status: 503 });
    return new Response(JSON.stringify({ spot_usd_oz: 4210, stale: false, price_as_of: now.toISOString() }), { status: 200 });
  };
  const tick = await fetchBackupTick(now, fetcher);
  expect(tick).toMatchObject({ source: "backup:xaus" });
  expect(tick!.bid).toBeCloseTo(4210 - BACKUP_SPREAD / 2, 6);
  expect(calls).toEqual(backupSources.map((s) => s.url));
});

test("no source answering well gives no price, and a thrown fetch does not escape", async () => {
  expect(await fetchBackupTick(now, async () => { throw new Error("offline"); })).toBeNull();
  expect(await fetchBackupTick(now, async () => new Response("{}", { status: 200 }))).toBeNull();
});

test("xaus is asked at most once a minute; its last price is used in between", async () => {
  let n = 0;
  const fetcher = async (url: string) => {
    if (url.includes("swissquote")) return new Response("busy", { status: 503 });
    n++;
    return new Response(JSON.stringify({ spot_usd_oz: 4210 + n, stale: false, price_as_of: now.toISOString() }), { status: 200 });
  };
  expect((await fetchBackupTick(now, fetcher))!.bid).toBeCloseTo(4211 - BACKUP_SPREAD / 2, 6);
  expect((await fetchBackupTick(new Date(now.getTime() + 30_000), fetcher))!.bid).toBeCloseTo(4211 - BACKUP_SPREAD / 2, 6);
  expect(n).toBe(1);
  expect((await fetchBackupTick(new Date(now.getTime() + 61_000), fetcher))!.bid).toBeCloseTo(4212 - BACKUP_SPREAD / 2, 6);
  expect(n).toBe(2);
});
