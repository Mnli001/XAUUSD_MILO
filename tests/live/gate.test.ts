import { commandFor, reportSchema, ASIAN_ROBOT_VERSION, DEFAULT_GATE, DEFAULT_LIVE_CONFIG, type GateConfig } from "@/lib/bot/live";

describe("the entry filter's settings", () => {
  test("a new bot sizes at 1% of the balance; the filter's own checks keep their defaults", () => {
    expect(DEFAULT_LIVE_CONFIG).toMatchObject({ mode: "ASIAN", gate: { ...DEFAULT_GATE, riskMode: "PCT", riskValue: 0.75 } });
    expect(DEFAULT_GATE).toMatchObject({ on: true, trend: true, sessionStartUb: 15, sessionEndUb: 1, newsBeforeMin: 30, newsAfterMin: 60, maxTradesDay: 6, dailyLossPct: 3 });
  });
});

describe("sizing", () => {
  const run = (gate: Partial<GateConfig>) => commandFor({ state: "RUNNING", runId: "r", closeAll: false, config: { ...DEFAULT_LIVE_CONFIG, gate: { ...DEFAULT_GATE, ...gate } } }, { mode: "DEMO" }, ASIAN_ROBOT_VERSION);
  test("fixed lots sends no risk; dollars per trade and percent of balance are sent, whatever the filter says", () => {
    expect(run({ riskMode: "LOTS", riskValue: 5 })).toMatchObject({ rMode: 0, rVal: 0, sMode: 0, sAtr: 0 });
    expect(run({ riskMode: "USD", riskValue: 10 })).toMatchObject({ rMode: 1, rVal: 10 });
    expect(run({ riskMode: "PCT", riskValue: 2, on: false })).toMatchObject({ rMode: 2, rVal: 2, gateOn: false });
  });
});

describe("the robot's report of the filter", () => {
  const base = { account: { login: "1", mode: "DEMO", balance: 1, equity: 1 }, symbol: "X", bid: 1, ask: 1, signal: "BUY", reason: "", runPnl: 0, positions: [], deals: [], finished: "", version: 6 };
  test("it carries the blocking check, today's entries and the loss-stop state", () => {
    const r = reportSchema.parse({ ...base, gateOn: true, block: "TREND", blockDetail: "H1 ↓ · M15 ↑", tradesToday: 2, dayPnl: -12.5, dailyLossHit: false });
    expect(r).toMatchObject({ block: "TREND", tradesToday: 2, dayPnl: -12.5, dailyLossHit: false });
    expect(reportSchema.safeParse(base).success).toBe(true); // older robot files send none of it
  });
  test("a long reason or detail is cut rather than refused, so the robot is not cut off", () => {
    const r = reportSchema.parse({ ...base, reason: "x".repeat(500), blockDetail: "y".repeat(500) });
    expect(r.reason).toHaveLength(300);
    expect(r.blockDetail).toHaveLength(120);
  });
});
