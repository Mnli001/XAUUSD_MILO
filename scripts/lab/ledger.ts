/**
 * The lab's memory as a table: every recorded run (scripts/lab/ledger.json), newest last.
 *   npx tsx scripts/lab/ledger.ts
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import type { LedgerEntry } from "./lib";

const file = path.resolve("scripts/lab/ledger.json");
const ledger: LedgerEntry[] = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : [];
console.table(ledger.map((e) => ({
  id: e.id, verdict: e.verdict, at: e.at.slice(0, 16), def: e.defHash.slice(0, 8), data: e.dataHash.slice(0, 8),
  params: Object.entries(e.params).map(([k, v]) => `${k}=${v}`).join(" ") || "-",
  "OOS n": e.metrics.oos.n, "/day": e.metrics.oos.perDay, "win%": e.metrics.oos.winPct, payoff: e.metrics.oos.payoff, expR: e.metrics.oos.exp, PF: e.metrics.oos.pf,
  p: e.metrics.p, "P(loss@100)": e.metrics.mc.pLoss100, "DD95 R": e.metrics.mc.ddP95, final: e.metrics.final ? e.metrics.final.exp : "sealed", flags: e.flags.length,
})));
