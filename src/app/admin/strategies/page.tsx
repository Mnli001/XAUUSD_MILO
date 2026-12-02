import { requireAdmin } from "@/lib/auth";
import { getViewer } from "@/lib/prefs.server";
import { methodCardOf, methodRows, RETIRE } from "@/lib/methods";
import { setMethodStatusAction } from "@/lib/actions/methods";

export const dynamic = "force-dynamic";

/** Every method's backtest, live record and members, with a manual stop / restore for the experimental ones. */
export default async function AdminStrategiesPage() {
  await requireAdmin(); // the layout's check does not guard this page: layouts do not re-run on navigation
  const v = await getViewer();
  const { t } = v;
  const rows = await methodRows(new Date());
  return (
    <div className="space-y-4 sm:space-y-5">
      <div>
        <h1 className="page-title">{t("Арилжааны аргууд", "Trading methods")}</h1>
        <p className="page-lede">{t(
          `Туршилтын арга ${RETIRE.minTrades}+ хаагдсан арилжаанд PF ${RETIRE.minPf}-өөс доош, эсвэл нийт ${RETIRE.minTotalR}R-ээс доош орвол цаг тутмын шалгалтаар автоматаар зогсоно.`,
          `An experimental method is stopped by the hourly check at a profit factor under ${RETIRE.minPf} over ${RETIRE.minTrades}+ closed trades, or below ${RETIRE.minTotalR}R in all.`,
        )}</p>
      </div>
      {rows.map((m) => {
        const c = methodCardOf(m, v);
        return (
          <section key={m.id} className="card space-y-2" aria-labelledby={`a-${m.id}`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <span className="rounded-md bg-zinc-500/15 px-1.5 py-0.5 text-xs font-semibold text-zinc-300">{c.badge}</span>
                <h2 id={`a-${m.id}`} className="card-title mt-2">{c.name} <span className="text-xs font-normal text-zinc-500">{m.id}</span></h2>
              </div>
              {m.status !== "core" && (
                <form action={setMethodStatusAction}>
                  <input type="hidden" name="id" value={m.id} />
                  <input type="hidden" name="status" value={m.status === "retired" ? "active" : "retired"} />
                  <button className="btn">{m.status === "retired" ? t("Сэргээх", "Restore") : t("Зогсоох", "Stop")}</button>
                </form>
              )}
            </div>
            <p className="text-sm text-zinc-300 tabular-nums">{t("Backtest: ", "Backtest: ")}{c.backtest}</p>
            <p className="text-xs text-zinc-500 tabular-nums">{c.halves}</p>
            <p className="text-sm text-zinc-300 tabular-nums">{t("Амьд: ", "Live: ")}{c.live}</p>
            <p className="text-sm text-zinc-300 tabular-nums">{t("Хэрэглэж буй: ", "Using it: ")}{c.members}</p>
          </section>
        );
      })}
    </div>
  );
}
