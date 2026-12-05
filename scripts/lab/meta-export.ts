/**
 * The frozen meta-labeling models as the lab trains them on the base context, in-sample facts only (no 2023 → number):
 * λ, the keep share, the threshold, the out-of-fold 2020–2022 average R before and after the filter, and the weights.
 *   npx tsx scripts/lab/meta-export.ts [id] [--json]
 */
import { loadData, makeCtx } from "./engine";
import { frozenOf, pooled } from "./meta";
import { BASE_PARAMS, BASES, POOL } from "./hypotheses/pool";

const args = process.argv.slice(2), want = args.find((a) => !a.startsWith("--")), json = args.includes("--json");
const ctx = makeCtx(loadData());
const out: Record<string, unknown> = {};
for (const h of BASES.filter((x) => !want || x.id === want)) {
  const md = frozenOf(ctx, h.id, h.trades(ctx, BASE_PARAMS[h.id]));
  out[h.id] = md;
  if (!json) console.log(`${h.id.padEnd(24)} IS ${String(md.isTrades).padStart(4)} · λ ${String(md.lambda).padStart(3)} · keep ${md.keep} · thr ${md.threshold.toFixed(3)} · OOF 2020–22 ${md.oof.n} trades ${md.oof.exp}R → kept ${md.oof.keptN} ${md.oof.keptExp}R`);
}
if (!want) {
  const { md } = pooled(ctx, POOL);
  out.pooled = md;
  if (!json) console.log(`${"pooled".padEnd(24)} IS ${String(md.isTrades).padStart(4)} · λ ${String(md.lambda).padStart(3)} · keep ${md.keep} · thr ${md.threshold.toFixed(3)} · OOF 2020–22 ${md.oof.n} trades ${md.oof.exp}R → kept ${md.oof.keptN} ${md.oof.keptExp}R`);
}
if (json) console.log(JSON.stringify(out, null, 1));
