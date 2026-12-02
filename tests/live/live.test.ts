import { commandFor, newToken, hashToken, reportSchema, ASIAN_ROBOT_VERSION, DEFAULT_LIVE_CONFIG, type LiveConfig, type SessionOrderFields } from "@/lib/bot/live";

const V = ASIAN_ROBOT_VERSION;
const cfg = (o: Partial<LiveConfig> = {}): LiveConfig => ({ ...DEFAULT_LIVE_CONFIG, ...o });
const demo = { mode: "DEMO" as const };
const real = { mode: "REAL" as const };
const running = (config: LiveConfig) => ({ state: "RUNNING" as const, runId: "r", closeAll: false, config });
const order = (o: Partial<SessionOrderFields> = {}): SessionOrderFields => ({ id: 1764147600, legacyId: 1764147600, dir: -1, risk: 7.5, rr: 3, ageSec: 40, entry: 4000, sl: 4007.5, tp: 3977.5, ...o });

test("a stopped bot tells the terminal to stop, and passes on a close-all request", () => {
  expect(commandFor({ state: "STOPPED", runId: null, closeAll: false, config: cfg() }, demo)).toMatchObject({ state: "STOPPED", closeAll: false });
  expect(commandFor({ state: "STOPPED", runId: null, closeAll: true, config: cfg() }, demo)).toMatchObject({ state: "STOPPED", closeAll: true });
});
test("a running bot sends every field older robot files read, as flat numbers", () => {
  expect(commandFor({ ...running(cfg()), runId: "r1" }, demo, V)).toEqual({
    state: "RUNNING", runId: "r1", lang: "mn", closeAll: false, mode: "ASIAN", lots: 0.01, maxPositions: 1, slAtr: 1.5, tpAtr: 2, profitTarget: 0, maxLoss: 0, reason: "",
    gateOn: false, gTrend: false, gSessionStart: 15, gSessionEnd: 15, gAtrMin: 0, gAtrMax: 0, gSpreadPct: 0, gRsiMax: 0, gExtAtr: 0, gMaxTrades: 0, gDailyLossPct: 0, blackouts: "",
    cMin: 0, cBuy: 0, cSell: 0, cTotal: 0, rMode: 2, rVal: 0.75, sMode: 0, sAtr: 0, sStop: 1.5, sRR: 2, protect: false, dId: 0, dDir: 0, dRisk: 0, dRR: 2, dAge: 0, dExit: 0, orders: "", oMaxAge: 1800, oSlipR: 0.3,
  });
});
test("a real account is traded only when the owner switched that on", () => {
  expect(commandFor(running(cfg({ allowReal: false })), real, V)).toMatchObject({ state: "STOPPED", reason: "REAL_NOT_ALLOWED" });
  expect(commandFor(running(cfg({ allowReal: true })), real, V)).toMatchObject({ state: "RUNNING" });
  expect(commandFor(running(cfg({ allowReal: false })), { mode: "CONTEST" }, V)).toMatchObject({ state: "RUNNING" });
});
test("tokens are random and only their hash needs storing", () => {
  const a = newToken(), b = newToken();
  expect(a).toMatch(/^[0-9a-f]{48}$/);
  expect(a).not.toBe(b);
  expect(hashToken(a)).toMatch(/^[0-9a-f]{64}$/);
  expect(hashToken(a)).toBe(hashToken(a));
  expect(hashToken(a)).not.toBe(hashToken(b));
});
test("a setting saved by an older version is ignored, not sent to the robot", () => {
  const old = { ...cfg(), maxSeconds: 120 } as unknown as LiveConfig;
  expect(commandFor(running(old), demo)).not.toHaveProperty("maxSeconds");
});
test("reports may carry the robot's version", () => {
  const base = { account: { login: "1", mode: "DEMO", balance: 1, equity: 1 }, symbol: "X", bid: 1, ask: 1, signal: "NONE", reason: "", runPnl: 0, positions: [], deals: [], finished: "" };
  expect(reportSchema.safeParse({ ...base, version: 2 }).success).toBe(true);
  expect(reportSchema.safeParse(base).success).toBe(true);
});

describe("the Setup signals", () => {
  test("the terminal is told to run the rule with one position and no money stops", () => {
    expect(commandFor(running(cfg({ rule: { lots: 0.03 } })), demo, V)).toMatchObject({ state: "RUNNING", mode: "ASIAN", lots: 0.03, maxPositions: 1, profitTarget: 0, maxLoss: 0 });
  });
  test("the robot is handed the site's breakout, the same one Telegram sends, with its own closing time", () => {
    expect(commandFor(running(cfg()), demo, V, "mn", [order({ exitAt: 1764273600 })])).toMatchObject({ dId: 1764147600, dDir: -1, dRisk: 7.5, dRR: 3, dAge: 40, dExit: 1764273600 });
    expect(commandFor(running(cfg()), demo, V)).toMatchObject({ dId: 0, dDir: 0, orders: "" });
    // an older file decided the trend on its own (an EMA cross) and would trade other days than the signal
    expect(commandFor(running(cfg()), demo, V - 1, "mn", [order()])).toMatchObject({ state: "STOPPED", reason: "OLD_ROBOT" });
  });
  test("it needs the robot file that carries the rule, and a real account still comes first", () => {
    for (const v of [undefined, 1, 2]) expect(commandFor(running(cfg()), demo, v)).toMatchObject({ state: "STOPPED", reason: "OLD_ROBOT" });
    expect(commandFor(running(cfg()), real, 3)).toMatchObject({ state: "STOPPED", reason: "REAL_NOT_ALLOWED" });
  });
});

describe("the robot's language", () => {
  const state = running(cfg());
  test("the command tells the robot which language to show, Mongolian unless told otherwise", () => {
    expect(commandFor(state, demo, 4).lang).toBe("mn");
    expect(commandFor(state, demo, 4, "en").lang).toBe("en");
    expect(commandFor({ ...state, state: "STOPPED" }, demo, 4, "en").lang).toBe("en");
  });
});
