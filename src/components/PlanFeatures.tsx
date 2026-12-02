import Link from "next/link";
import type { T } from "@/lib/i18n";
import type { Tier } from "@/lib/tiers";

export type PlanFeature = { title: string; body: string; href: string; soon?: boolean };

/**
 * What each tier adds on top of the one below it. Every item is a page or message that exists in the app today,
 * except the ones marked `soon`, which are said to be coming and are not sold as ready.
 */
export const tierFeatures = (t: T): Record<Tier, PlanFeature[]> => ({
  SIGNAL: [
    { title: t("Telegram дохио", "Telegram signals"), body: t("Зураг + текст: чиглэл, орох үнэ, stop, target. 15 минутын лаа хаагдсанаас ~2 минутын дотор.", "Picture + text: side, entry, stop, target. Within ~2 minutes of the 15-minute candle closing."), href: "/settings" },
    { title: t("Setup хуудас", "Setup page"), body: t("3 сешний breakout live чарт дээр: хүрээ, орох цэг, stop, target.", "The 3 session breakouts on the live chart: range, entry, stop, target."), href: "/setup" },
    { title: t("Өнөөдөр", "Today"), body: t("Давамгай тал, цаг тутмын өсөх/унах магадлал, түвшингүүд, дохионы тайлбар.", "The leading side, hourly rise/fall odds, key levels, why a signal came."), href: "/today" },
    { title: t("Өглөөний тойм ба мэдээний сануулга", "Morning brief and news heads-ups"), body: t("Даваа–баасан 08:00-д Telegram-аар тойм, чухал мэдээ гарахын өмнө сануулга.", "A Telegram brief at 08:00 Monday to Friday, and a heads-up before key releases."), href: "/settings" },
    { title: t("Үнийн сэрэмжлүүлэг", "Price alerts"), body: t("Үнэ таны түвшинд хүрэхэд утас, Telegram руу.", "To your phone and Telegram when the price reaches your level."), href: "/today" },
    { title: t("Сургалтын 8–9-р бүлэг ба гэрчилгээ", "Course chapters 8–9 and the certificate"), body: t("Систем, дохиог хэрхэн ашиглах ахисан хичээлүүд. Бүх бүлгийг дуусгавал жинхэнэ эсэхийг нь шалгаж болох гэрчилгээ авна.", "The advanced lessons on the system and using its signals. Finish every chapter for a certificate anyone can check."), href: "/learn" },
    { title: t("Demo робот", "Demo robot"), body: t("Робот Demo trade дансан дээр дохиог өөрөө арилжаална. Мөнгө эрсдэлгүй туршина.", "The robot trades the signals on a Demo trade account by itself. Try it with no money at risk."), href: "/demo" },
  ],
  ROBOT: [
    { title: t("MT5 робот (XauBot)", "MT5 robot (XauBot)"), body: t("Дохиог таны MT5 данс дээр автоматаар нээж, хаана. Эрсдэл, асаах/зогсоохыг вэбээс.", "Opens and closes the signals on your own MT5 account. Risk, start and stop from the web."), href: "/bot" },
    { title: t("Роботын мэдэгдэл", "Robot notices"), body: t("Робот зогсох, чимээгүй болох, алдаа гарахад Telegram-аар шууд.", "On Telegram the moment the robot stops, goes quiet or hits an error."), href: "/bot" },
    { title: t("Автомат журнал ба гүйцэтгэл", "Automatic journal and performance"), body: t("MT5-ын хаасан арилжаа автоматаар орж, win rate, P&L, drawdown-ыг задлана.", "Your MT5 closed trades arrive on their own, with win rate, P&L and drawdown broken down."), href: "/journal" },
  ],
  PRO: [
    { title: t("Prop firm горим", "Prop firm mode"), body: t("Өдрийн болон нийт алдагдлын хязгаар, зорилго — робот хязгаарт хүрэхээс өмнө зогсоно.", "Daily and total loss limits and the target: the robot stops before a limit is reached."), href: "/bot" },
    { title: t("Нөхцөлийн сэрэмжлүүлэг", "Condition alerts"), body: t("Үнэ биш нөхцөл: EMA50/200 огтлолцох, RSI, өчигдрийн high/low эвдэх, sweep хийхэд мэдэгдэнэ.", "Conditions, not prices: a notice when EMA50/200 cross, on RSI, when yesterday's high or low breaks or is swept."), href: "/today" },
    { title: t("Үүлэн робот 24/5", "Cloud robot 24/5"), body: t("Компьютер асаалттай байлгахгүйгээр робот ажиллана.", "The robot runs without your computer staying on."), href: "/plans", soon: true },
  ],
});

/** Open to everyone registered, with no plan. */
export const freeFeatures = (t: T): string[] => [
  t("Сургалтын 1–7, 10-р бүлэг", "Course chapters 1–7 and 10"),
  t("Demo trade ба сарын Demo тэмцээн", "Demo trade and the monthly Demo contest"),
  t("lot тооцоолуур", "the lot calculator"),
  t("мэдээний календарь", "the news calendar"),
  t("гараар хөтлөх журнал", "the hand-written journal"),
  t("чарт, зураглал", "the chart and drawings"),
  t("24 цагаас өмнөх дохионы түүх", "signal history older than 24 hours"),
];

/** Every ready feature of every tier, for checks that each one points at a real page. */
export const planFeatures = (t: T): PlanFeature[] => Object.values(tierFeatures(t)).flat().filter((f) => !f.soon);

function Check() {
  return (
    <svg aria-hidden viewBox="0 0 20 20" className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" fill="currentColor">
      <path fillRule="evenodd" d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm3.7-9.3a1 1 0 0 0-1.4-1.4L9 10.6 7.7 9.3a1 1 0 0 0-1.4 1.4l2 2a1 1 0 0 0 1.4 0l4-4Z" clipRule="evenodd" />
    </svg>
  );
}

/** One tier's own features. `links` turns each ready title into a link to its page (for signed-in readers). */
export function TierFeatureList({ t, tier, links = false, className = "" }: { t: T; tier: Tier; links?: boolean; className?: string }) {
  return (
    <ul className={`grid gap-y-3 ${className}`}>
      {tierFeatures(t)[tier].map((f) => (
        <li key={f.title} className="flex gap-2.5">
          <Check />
          <span className="min-w-0 text-sm">
            {links && !f.soon
              ? <Link href={f.href} className="font-semibold text-zinc-100 underline-offset-4 hover:text-amber-200 hover:underline">{f.title}</Link>
              : <span className="font-semibold text-zinc-100">{f.title}</span>}
            {f.soon && <span className="ml-1.5 rounded-full border border-zinc-600 px-1.5 py-px text-[11px] text-zinc-400">{t("удахгүй", "soon")}</span>}
            <span className="block leading-relaxed text-zinc-400">{f.body}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Every ready feature, all tiers together (the old single list), kept for places that show what plans open at all. */
export function PlanFeatureList({ t, links = false, className = "" }: { t: T; links?: boolean; className?: string }) {
  return (
    <ul className={`grid gap-x-6 gap-y-3.5 sm:grid-cols-2 ${className}`}>
      {planFeatures(t).map((f) => (
        <li key={f.title} className="flex gap-3">
          <Check />
          <span className="min-w-0">
            {links
              ? <Link href={f.href} className="font-semibold text-zinc-100 underline-offset-4 hover:text-amber-200 hover:underline">{f.title}</Link>
              : <span className="font-semibold text-zinc-100">{f.title}</span>}
            <span className="block text-sm leading-relaxed text-zinc-400">{f.body}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
