/**
 * The experimental methods exactly as encoded (src/lib/setup/expRules.ts expTrades) replayed on the broker's candles
 * (MT5 Common\Files xau_*.csv, 2019 →), next to the core 3 session breakouts (lib/bot/ideas SESSION_IDEAS, the site's
 * engine). Exp trades enter at the signal bar's close and pay the spread as spread / risk in R; no news filter (the
 * export has no release times). Halves split at 2023-01-01, as the research scripts. Prints the rows behind EXP_BACKTEST.
 * The core and the methods with the quality filter (src/lib/setup/quality.ts) skip what it turns down, as live.
 *   npx tsx scripts/exp-methods-check.ts
 */
import { load } from "./broker-data";
import { ideaContext, ideaTrades, RECORD_BALANCE, SESSION_IDEAS } from "../src/lib/bot/ideas";
import { EXP_RULES, expTrades } from "../src/lib/setup/expRules";
import { type QualityMethod, qualitySkips, skipKey } from "../src/lib/setup/quality";

const CUT = Date.UTC(2023, 0, 1), WK = 7 * 864e5;
const m15 = load("m15", "EU"), h4 = load("h4", "EU"), d1 = load("d1", "EU");
const { ctx, ready } = ideaContext({ m15, h4, d1, news: [] });
// The export carries a few 2013 bars; the research (and the M15 history proper) starts 2019-01-01.
const t0 = Math.max(m15[ready].time.getTime(), Date.UTC(2019, 0, 1)), t1 = m15.at(-1)!.time.getTime();
const days = (a: number, b: number) => ((b - a) / WK) * 5; // weekdays

type T = { at: number; r: number };
function stats(ts: T[], from: number, to: number) {
  let w = 0, g = 0, l = 0, s = 0, pk = 0, dd = 0;
  for (const x of ts) { if (x.r > 0) { w++; g += x.r; } else l -= x.r; s += x.r; pk = Math.max(pk, s); dd = Math.max(dd, pk - s); }
  const n = ts.length;
  return { n, perDay: +(n / days(from, to)).toFixed(2), winPct: +((100 * w) / Math.max(1, n)).toFixed(1), pf: +(l > 0 ? g / l : 0).toFixed(2), avgR: +(s / Math.max(1, n)).toFixed(3), totalR: +s.toFixed(1), maxDdR: +dd.toFixed(1) };
}
const row = (name: string, all0: T[]) => {
  const ts = all0.filter((x) => x.at >= t0);
  const all = stats(ts, t0, t1), a = stats(ts.filter((x) => x.at < CUT), t0, CUT), b = stats(ts.filter((x) => x.at >= CUT), CUT, t1);
  console.log(`${name.padEnd(18)} all ${JSON.stringify(all)}\n${"".padEnd(18)} 1st ${JSON.stringify(a)}\n${"".padEnd(18)} 2nd ${JSON.stringify(b)}`);
  return all;
};

console.log(`broker M15 ${new Date(t0).toISOString().slice(0, 10)} → ${m15.at(-1)!.time.toISOString().slice(0, 10)}, ${m15.length} bars`);
let perDay = 0;
const scores = { daily: ctx.daily, h4: ctx.h4, atrD: ctx.atrD };
const skips = { "core-sessions": qualitySkips("core-sessions", m15, scores, []), "exp-ny-orb": qualitySkips("exp-ny-orb", m15, scores, []) } as Record<string, Set<string>>;
const core = SESSION_IDEAS.flatMap((idea) => ideaTrades({ ctx, ready }, { ...idea, build: (c) => idea.build(c).map((o, i) => (o && skips["core-sessions"].has(skipKey(idea.name, c.m15[i].time.getTime() + 9e5)) ? null : o)) }, RECORD_BALANCE))
  .map((x) => ({ at: x.openedAt.getTime(), r: x.r })).sort((a, b) => a.at - b.at);
perDay += row("core (3 sessions, quality filter)", core).perDay;
for (const spread of [0.3, 0.5]) {
  console.log(`\n— experimental, spread $${spread}`);
  for (const rule of EXP_RULES) {
    const ts = expTrades(rule, m15, scores, [], Infinity, skips[rule.id as QualityMethod]).filter((x) => x.i >= ready && x.end).map((x) => ({ at: x.at.getTime(), r: x.end!.r - spread / Math.abs(x.entry - x.stop) }));
    const all = row(rule.id, ts);
    if (spread === 0.3) perDay += all.perDay;
  }
  if (spread === 0.3) console.log(`\ncore + all experimental: ${perDay.toFixed(2)} signals per weekday`);
}
