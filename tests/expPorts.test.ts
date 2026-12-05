/**
 * Each live 🧪 method (src/lib/setup/expRules.ts) takes exactly the trades its quant-lab hypothesis takes at the
 * parameters the ledger recorded, on a sample of the broker's own candles (Jan–Mar 2024, tests/fixtures). The full
 * 2019 → 2026 check is `npx tsx scripts/lab/port-check.ts`.
 */
import { readFileSync } from "node:fs";
import type { Candle } from "@/lib/analysis/indicators";
import { EXP_RULES, expTrades } from "@/lib/setup/expRules";
import { makeCtx } from "../scripts/lab/engine";
import { HYPOTHESES } from "../scripts/lab/hypotheses";

type Row = [number, number, number, number, number];
const raw = JSON.parse(readFileSync("tests/fixtures/broker-sample.json", "utf8")) as Record<"m15" | "h4" | "d1", Row[]>;
const bars = (rows: Row[]): Candle[] => rows.map(([t, open, high, low, close]) => ({ time: new Date(t * 1000), open, high, low, close }));
const ctx = makeCtx({ m15: bars(raw.m15), h4: bars(raw.h4), d1: bars(raw.d1), hash: "fixture" });
const ledger = JSON.parse(readFileSync("scripts/lab/ledger.json", "utf8")) as { id: string; params: Record<string, number | string> }[];

test.each(EXP_RULES.map((r) => [r.id, r] as const))("%s: the live rule takes the lab's trades", (id, rule) => {
  const h = HYPOTHESES.find((x) => x.id === id)!;
  const lab = h.trades(ctx, ledger.findLast((e) => e.id === id)!.params);
  const live = expTrades(rule, ctx.m15, ctx.scores, []).filter((x) => x.i >= ctx.ready && x.end);
  const key = (i: number, side: number, risk: number, rr: number) => `${i}|${side}|${risk.toFixed(4)}|${rr}`;
  expect(live.map((x) => key(x.i, x.side, Math.abs(x.entry - x.stop), x.rr))).toEqual(lab.map((t) => key(t.i, t.side, t.risk, t.rr)));
  expect(lab.length).toBeGreaterThan(3); // 4 (late drift, Monday gap) to 49 (RSI) trades in the quarter
});
