// i18n-content: mn-only — the certificate is the course's, written for Mongolian learners; the page chrome around it is bilingual.
import Link from "next/link";
import { getViewer } from "@/lib/prefs.server";
import { findCertificate } from "@/lib/learn/progress";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const { t } = await getViewer();
  return { title: `${t("Гэрчилгээ шалгах", "Check a certificate")} — XAU Analytics` };
}

/** Anyone can check a course certificate by its number: whose it is and when it was earned, or that it is not one of ours. */
export default async function VerifyPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const v = await getViewer();
  const { t } = v;
  const hit = await findCertificate(decodeURIComponent(code));
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-5 px-5 py-10">
      <p className="font-display text-xl text-amber-300">XAU Analytics</p>
      <section className={`card ${hit ? "border-emerald-500/40" : "border-red-500/40"}`} aria-live="polite">
        <p className="text-sm text-zinc-400 tabular-nums">{t("Гэрчилгээний дугаар", "Certificate number")}: <b className="text-zinc-100">{decodeURIComponent(code).toUpperCase()}</b></p>
        {hit ? <>
          <h1 className="mt-3 text-2xl font-semibold text-emerald-300">✓ {t("Жинхэнэ гэрчилгээ", "A genuine certificate")}</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-zinc-200">
            {t(`${hit.name} алтны (XAUUSD) арилжааны 10 бүлэг бүхий сургалтыг бүрэн дүүргэж, бүх шалгалтыг тэнцсэн. Олгосон огноо: ${v.date(hit.finishedAt)}.`, `${hit.name} completed the 10-chapter gold (XAUUSD) trading course and passed every quiz. Issued on ${v.date(hit.finishedAt)}.`)}
          </p>
        </> : <>
          <h1 className="mt-3 text-2xl font-semibold text-red-300">{t("Ийм гэрчилгээ олдсонгүй", "No such certificate")}</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-zinc-300">{t("Энэ дугаартай гэрчилгээ манай сайт олгоогүй байна. Дугаараа (XAU-xxxxxxxx) зөв бичсэн эсэхээ шалгаарай.", "Our site has issued no certificate with this number. Check it is written right (XAU-xxxxxxxx).")}</p>
        </>}
        <p className="mt-4 text-xs leading-relaxed text-zinc-500">{t("Гэрчилгээ нь сургалтын мэдлэгийг гэрчилнэ. Санхүүгийн мэргэжлийн лиценз, арилжааны ашгийн баталгаа биш.", "The certificate vouches for the course's knowledge. It is not a financial licence or a promise of trading profit.")}</p>
      </section>
      <Link href="/" className="text-sm text-zinc-400 hover:text-zinc-200">← XAU Analytics</Link>
    </main>
  );
}
