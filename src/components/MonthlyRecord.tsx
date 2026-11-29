import type { MonthTotals } from "@/lib/monthly";
import { monthName } from "@/lib/monthly";
import type { Viewer } from "@/lib/viewer";

const rText = (r: number) => `${r > 0 ? "+" : r < 0 ? "−" : ""}${Math.abs(r).toFixed(2)}R`;

/** The forward record month by month, losing months shown the same as the rest. */
export function MonthlyRecord({ months, v }: { months: MonthTotals[]; v: Viewer }) {
  const { t } = v;
  if (!months.length) return null;
  return (
    <div id="monthly" className="scroll-mt-6">
      <h3 className="text-base font-semibold text-zinc-50">{t("Сар бүрээр", "Month by month")}</h3>
      <p className="mt-1 max-w-prose text-sm text-zinc-400">{t("Сар бүр шинэ мөр нэмэгдэж, тайлан нь Telegram-аар очно. Алдагдалтай сарыг ч нуухгүй.", "A new row each month, and the report goes out on Telegram. Losing months are not hidden.")}</p>
      <div className="table-card mt-3">
        <table className="w-full border-collapse">
          <thead>
            <tr className="border-b border-zinc-800">
              <th className="th">{t("Сар", "Month")}</th>
              <th className="th text-right">{t("Дохио", "Signals")}</th>
              <th className="th hidden text-right sm:table-cell">{t("Ашигтай", "Won")}</th>
              <th className="th hidden text-right sm:table-cell">{t("Алдагдалтай", "Lost")}</th>
              <th className="th text-right">{t("Үр дүн", "Result")}</th>
            </tr>
          </thead>
          <tbody>
            {months.map((m) => (
              <tr key={m.month} className="border-b border-zinc-800/60 last:border-0">
                <td className="td">{monthName(m.month, v)}{m.totalR < 0 && <span className="ml-2 rounded bg-red-500/15 px-1.5 py-0.5 text-[11px] font-bold text-red-300">{t("алдагдалтай сар", "losing month")}</span>}</td>
                <td className="td text-right tabular-nums">{m.signals}{m.open ? <span className="text-zinc-500">{t(` (${m.open} нээлттэй)`, ` (${m.open} open)`)}</span> : null}</td>
                <td className="td hidden text-right tabular-nums text-emerald-400 sm:table-cell">{m.wins}</td>
                <td className="td hidden text-right tabular-nums text-red-400 sm:table-cell">{m.losses}</td>
                <td className={`td text-right font-semibold tabular-nums ${m.totalR > 0 ? "text-emerald-400" : m.totalR < 0 ? "text-red-400" : "text-zinc-300"}`}>{rText(m.totalR)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
