import { requireUser } from "@/lib/auth";
import { getT, getViewer } from "@/lib/prefs.server";
import { activeMethods, BACKTEST, DAILY_CAP, expectedPerDay, methodCardOf, methodRows, methodStatuses, offOf, PROMOTE, RETIRE } from "@/lib/methods";
import { EXP_SIZE } from "@/lib/setup/expRules";
import { MethodCards } from "@/components/MethodCards";
import { savePaperAction } from "@/lib/actions/methods";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const t = await getT();
  return { title: t("Арга барил сонгох", "Choose your methods") };
}

/**
 * Members choose which methods their robot trades (the core by default), and whether 🧪 paper signals reach them at all.
 * Every sending method's signals reach them unless they mute paper; the switch on each card is the robot's.
 */
export default async function StrategiesPage() {
  const user = await requireUser();
  const v = await getViewer();
  const { t } = v;
  const now = new Date();
  const [rows, st] = await Promise.all([methodRows(now), methodStatuses()]);
  const on = activeMethods(user.methods, offOf(st));
  const perDay = expectedPerDay(st);
  return (
    <div className="space-y-4 sm:space-y-5">
      <div>
        <h1 className="page-title">{t("Арга барил сонгох", "Choose your methods")}</h1>
        <p className="page-lede">{t(
          `✅ Баталгаатай (үндсэн) арга өдөрт ~${BACKTEST.core.perDay} дохио өгдөг, робот үүнийг автоматаар арилжаална. 🧪 Туршилтын аргуудын дохио цаасан туршилт гэж тэмдэглэгдэн бүгдэд ирнэ (бүгдийг нийлүүлбэл ажлын өдөрт ~${perDay.toFixed(1)}, нэг хүнд өдөрт ${DAILY_CAP}-аас ихгүй). Робот туршилтын аргыг зөвхөн та доор асаасан бол ердийн хэмжээний ×${EXP_SIZE}-аар арилжаална.`,
          `✅ The proven (core) method gives about ${BACKTEST.core.perDay} signals a day and the robot trades it by default. 🧪 Paper methods' signals reach everyone, marked as a paper test (about ${perDay.toFixed(1)} a weekday all together, never more than ${DAILY_CAP} a day to one member). The robot trades a paper method only if you turn it on below, at ×${EXP_SIZE} your usual size.`,
        )}</p>
      </div>
      <form action={savePaperAction} className="glass-banner flex flex-wrap items-center justify-between gap-3">
        <p className="min-w-0 flex-1 text-sm text-zinc-200">{user.paperMuted
          ? t("🧪 Туршилтын дохио танд ирэхгүй байна (роботдоо асаасан аргуудынх ирнэ).", "🧪 Paper signals are muted for you (the ones you turned on for your robot still come).")
          : t("🧪 Туршилтын дохио танд Telegram, утас, сайтаар ирж байна.", "🧪 Paper signals reach you on Telegram, your phone and the site.")}</p>
        <input type="hidden" name="muted" value={user.paperMuted ? "0" : "1"} />
        <button className="btn-ghost">{user.paperMuted ? t("Туршилтын дохиог асаах", "Turn paper signals on") : t("Туршилтын дохиог унтраах", "Mute paper signals")}</button>
      </form>
      <MethodCards cards={rows.map((m) => methodCardOf(m, v))} on={on} />
      <p className="text-xs text-zinc-500">{t(
        `Эрэмбэ: 10-аас дээш амьд арилжаатай арга амьд нийт R-ээр, бусад нь backtest-ийн дундаж R-ээр. Туршилтын арга ${PROMOTE.minTrades}+ амьд арилжаанд PF ${PROMOTE.minPf}+, дундаж +${PROMOTE.minAvgR}R-ээс дээш гарвал автоматаар ✅ Баталгаажсан болно. ${RETIRE.minTrades}+ арилжаанд PF ${RETIRE.minPf}-өөс доош, нийт ${RETIRE.minTotalR}R-ээс доош, эсвэл уналт нь Monte Carlo-ийн 95%-иас гүнзгий бол зогсож, нөөцөөс дараагийн арга орж ирнэ. Туршилтын захиалгыг робот v3.80 ба түүнээс шинэ хувилбар л авна. Статистик, санхүүгийн зөвлөгөө биш.`,
        `Order: methods with 10+ live trades by live total R, the rest by backtest average R. A paper method is promoted to ✅ Proven live on its own at ${PROMOTE.minTrades}+ live trades with PF ${PROMOTE.minPf}+ and an average above +${PROMOTE.minAvgR}R. It stops at a PF under ${RETIRE.minPf} over ${RETIRE.minTrades}+ trades, below ${RETIRE.minTotalR}R in all, or at a drawdown past its Monte Carlo 95th percentile, and the next method in reserve takes its place. Only robot v3.80 or newer takes paper orders. Statistics, not financial advice.`,
      )}</p>
    </div>
  );
}
