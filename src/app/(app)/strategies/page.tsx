import { requireUser } from "@/lib/auth";
import { getT, getViewer } from "@/lib/prefs.server";
import { activeMethods, BACKTEST, methodCardOf, methodRows, retiredMethods } from "@/lib/methods";
import { EXP_SIZE } from "@/lib/setup/expRules";
import { MethodCards } from "@/components/MethodCards";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const t = await getT();
  return { title: t("Арга барил сонгох", "Choose your methods") };
}

/** Members pick which methods send them signals and robot orders: the core, plus any experimental ones. */
export default async function StrategiesPage() {
  const user = await requireUser();
  const v = await getViewer();
  const { t } = v;
  const now = new Date();
  const [rows, retired] = await Promise.all([methodRows(now), retiredMethods()]);
  const on = activeMethods(user.methods, retired);
  const perDay = rows.filter((m) => m.status !== "retired").reduce((s, m) => s + BACKTEST[m.id].perDay, 0);
  return (
    <div className="space-y-4 sm:space-y-5">
      <div>
        <h1 className="page-title">{t("Арга барил сонгох", "Choose your methods")}</h1>
        <p className="page-lede">{t(
          `Үндсэн арга өдөрт дунджаар ${BACKTEST.core.perDay} дохио өгдөг. 🧪 Туршилтын аргуудыг нэмж асаавал илүү олон дохио ирнэ (бүгдийг асаавал өдөрт ~${perDay.toFixed(1)}, backtest). Туршилтын дохио ердийн хэмжээний ×${EXP_SIZE}-аар арилжаалагдана, ахиц нь үндсэнийхээс сул. Сонголт тань Telegram, сайтын дохио, роботын захиалгад хамаарна.`,
          `The core method gives about ${BACKTEST.core.perDay} signals a day. Turn on 🧪 experimental methods for more (about ${perDay.toFixed(1)} a day with all on, in the backtest). Experimental signals trade at ×${EXP_SIZE} your usual size and their edge is weaker than the core's. Your choice applies to Telegram, the site's alerts and the robot's orders.`,
        )}</p>
      </div>
      <MethodCards cards={rows.map((m) => methodCardOf(m, v))} on={on} />
      <p className="text-xs text-zinc-500">{t(
        "Эрэмбэ: 10-аас дээш амьд арилжаатай арга амьд нийт R-ээр, бусад нь backtest-ийн дундаж R-ээр. Туршилтын арга 20+ арилжаанд PF 0.9-өөс доош, эсвэл нийт −8R-ээс доош орвол автоматаар зогсож, гишүүд нь үндсэн арга руу шилжинэ. Туршилтын захиалгыг робот v3.80 ба түүнээс шинэ хувилбар л авна. Статистик, санхүүгийн зөвлөгөө биш.",
        "Order: methods with 10+ live trades by live total R, the rest by backtest average R. An experimental method stops on its own at a profit factor under 0.9 over 20+ trades, or below −8R in all, and its members go back to the core. Only robot v3.80 or newer takes experimental orders. Statistics, not financial advice.",
      )}</p>
    </div>
  );
}
