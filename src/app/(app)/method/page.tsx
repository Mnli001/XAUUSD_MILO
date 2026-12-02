import { requireUser } from "@/lib/auth";
import { getT, getViewer } from "@/lib/prefs.server";
import { OPENING, currentInterview, hasFinishedInterview, interviewLocale } from "@/lib/methodChat";
import { MethodChat } from "@/components/MethodChat";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const t = await getT();
  return { title: t("Миний арга барил", "My trading method") };
}

/** "Таны арга барил": a two-minute AI interview about how the member trades; the totals guide what gets built next. */
export default async function MethodPage() {
  const user = await requireUser();
  const v = await getViewer();
  const { t } = v;
  const [open, finished] = await Promise.all([currentInterview(user.id), hasFinishedInterview(user.id)]);
  // an interview keeps the language it started in
  const lang = open?.locale === "en" || open?.locale === "mn" ? open.locale : interviewLocale(v.locale);
  return (
    <div className="mx-auto max-w-2xl space-y-4 sm:space-y-5">
      <div>
        <h1 className="page-title">{t("Таны арга барил", "Your trading method")}</h1>
        <p className="page-lede">{t("Та хэрхэн арилжаа хийдгээ 2 минутад хэлж өгөөч. Бид хамгийн олон хүний хэрэглэдэг аргыг туршиж системд нэмнэ.", "Tell us how you trade in 2 minutes. We'll test the methods most members use and add them to the system.")}</p>
      </div>
      <MethodChat opening={OPENING[lang]} initial={open?.transcript ?? []} finished={finished} />
    </div>
  );
}
