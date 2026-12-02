import { requireAdmin } from "@/lib/auth";
import { getViewer } from "@/lib/prefs.server";
import { methodsOverview, type Count } from "@/lib/methodChat";
import type { T } from "@/lib/i18n";

export const dynamic = "force-dynamic";

const METHOD_NAMES: Record<string, string> = {
  session_breakout: "Session breakout", smc_order_block: "SMC order block", fvg: "FVG", ict_silver_bullet: "ICT silver bullet",
  ict_ote: "ICT OTE", fibonacci: "Fibonacci", support_resistance: "Support / resistance", trendline: "Trendline",
  moving_average: "Moving average", rsi_macd: "RSI / MACD", price_action: "Price action", volume_profile: "Volume profile",
  news: "News", scalping: "Scalping", swing: "Swing", other: "Other",
};
const sessionName = (k: string, t: T) => ({
  asia: t("Ази", "Asia"), london: t("Лондон", "London"), new_york: t("Нью-Йорк", "New York"),
  london_ny_overlap: t("Лондон/Нью-Йорк давхцал", "London/New York overlap"), any: t("Ямар ч цагт", "Any time"),
}[k] ?? k);
const experienceName = (k: string, t: T) => ({ beginner: t("Анхан", "Beginner"), intermediate: t("Дунд", "Intermediate"), advanced: t("Ахисан", "Advanced") }[k] ?? t("Тодорхойгүй", "Unknown"));

function Breakdown({ title, rows, total, name, t }: { title: string; rows: Count[]; total: number; name: (k: string) => string; t: T }) {
  return (
    <section className="card">
      <h2 className="card-title">{title}</h2>
      {rows.length === 0 ? <p className="text-sm text-zinc-500">{t("Одоогоор хариулт алга.", "No answers yet.")}</p> : (
        <table className="w-full text-sm">
          <thead className="sr-only"><tr><th>#</th><th>{t("Нэр", "Name")}</th><th>{t("Хүн", "People")}</th><th>%</th></tr></thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.key} className="border-t first:border-t-0" style={{ borderColor: "var(--hairline)" }}>
                <td className="py-2 pr-2 text-zinc-500 tabular-nums">{i + 1}</td>
                <td className="w-full py-2 text-zinc-100">{name(r.key)}</td>
                <td className="py-2 pl-3 text-right font-semibold text-zinc-50 tabular-nums">{r.count}</td>
                <td className="py-2 pl-3 text-right text-zinc-400 tabular-nums">{total ? Math.round((r.count / total) * 100) : 0}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

/** What the members' interviews add up to: which methods to test and build next. */
export default async function AdminMethodsPage() {
  await requireAdmin(); // the layout's check does not guard this page: layouts do not re-run on navigation
  const v = await getViewer();
  const { t } = v;
  const { stats, latest } = await methodsOverview();
  const n = stats.total;
  return (
    <div className="space-y-4 sm:space-y-5">
      <div>
        <h1 className="page-title">{t("Гишүүдийн арга барил", "Members' methods")}</h1>
        <p className="page-lede">{t(`${n} хүний санааг нэгтгэсэн. Хамгийн олон хүний хэрэглэдэг аргаас эхэлж туршина.`, `${n} members' answers combined. Test the most used methods first.`)}</p>
      </div>
      <p className="card text-sm text-zinc-300">
        <span className="num text-3xl text-zinc-50">{n}</span> <span className="ml-2">{t("дууссан ярилцлага", "finished interviews")}</span>
      </p>
      <div className="grid gap-4 sm:gap-5 lg:grid-cols-2">
        <Breakdown title={t("Арга (хүний тоогоор)", "Methods (by members)")} rows={stats.methods} total={n} name={(k) => METHOD_NAMES[k] ?? k} t={t} />
        <div className="space-y-4 sm:space-y-5">
          <Breakdown title={t("Timeframe", "Timeframes")} rows={stats.timeframes} total={n} name={(k) => k} t={t} />
          <Breakdown title={t("Session", "Sessions")} rows={stats.sessions} total={n} name={(k) => sessionName(k, t)} t={t} />
        </div>
        <Breakdown title={t("Өдөрт хүсдэг арилжааны тоо", "Trades per day wanted")} rows={stats.tradesPerDay} total={n} name={(k) => (k === "?" ? t("Хэлээгүй", "Not said") : k)} t={t} />
        <Breakdown title={t("Туршлага", "Experience")} rows={stats.experience} total={n} name={(k) => experienceName(k, t)} t={t} />
      </div>
      <section className="card">
        <h2 className="card-title">{t("Сүүлийн 50 товчлол", "Latest 50 summaries")}</h2>
        {latest.length === 0 ? <p className="text-sm text-zinc-500">{t("Одоогоор хариулт алга.", "No answers yet.")}</p> : (
          <ul className="space-y-3">
            {latest.map((s, i) => (
              <li key={i} className="border-t pt-3 first:border-t-0 first:pt-0" style={{ borderColor: "var(--hairline)" }}>
                <p className="text-xs text-zinc-500 tabular-nums">#{s.tag} · {v.date(s.at)} · {s.locale} · {s.methods.map((m) => METHOD_NAMES[m] ?? m).join(", ")}</p>
                <p className="mt-1 text-sm text-zinc-200">{s.summary}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
