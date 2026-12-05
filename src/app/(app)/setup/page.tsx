import { requireUser } from "@/lib/auth";
import { getViewer } from "@/lib/prefs.server";
import { paywallFor } from "@/lib/paywall.server";
import { PlansCard } from "@/components/Paywall";
import { choosePlanAction } from "@/lib/actions/payments";
import { methodStatuses } from "@/lib/methods";
import { signalsBoard } from "@/lib/signalsBoard";
import { SignalsBoard } from "@/components/SignalsBoard";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const t = (await getViewer()).t;
  return { title: t("Дохио", "Signals") };
}

/** Signals: today's timeline, active signals, closed ones and every method's live record. Built on the server, live on the client. */
export default async function SignalsPage() {
  const v = await getViewer();
  const { t } = v;
  const now = new Date();
  const user = await requireUser();
  const { paid, tier, payOn, contact } = paywallFor(user, now);
  const board = await signalsBoard(user, await methodStatuses(), now, v);
  // without a plan no levels, sides or results leave the server
  const shown = paid ? board : { ...board, active: [], closed: [], timeline: board.timeline.map((i) => ({ ...i, side: null, r: null })) };
  return (
    <div className="reveal space-y-5 sm:space-y-6">
      <header>
        <h1 className="page-title">{t("Дохио", "Signals")}</h1>
        <p className="page-lede mt-3">{t("✅ Баталгаатай дохиог робот автоматаар арилжаална. 🧪 Туршилтын дохио нь цаасан туршилт: бодит үр дүнгээ цуглуулж байгаа, робот зөвхөн та асаасан үед ×0.5 хэмжээгээр орно.", "The robot trades ✅ Proven signals automatically. 🧪 Paper signals are a paper test still building a live record: the robot trades them only if you turn them on, at ×0.5 size.")}</p>
      </header>
      {!paid && <PlansCard t={t} choose={choosePlanAction} payOn={payOn} contact={contact} tier={tier} compact />}
      <SignalsBoard board={shown} locked={!paid} />
    </div>
  );
}
