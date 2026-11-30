// i18n-content: mn-only — the certificate is the course's, written for Mongolian learners; the page chrome around it is bilingual.
import Link from "next/link";
import { headers } from "next/headers";
import { requireUser } from "@/lib/auth";
import { getViewer } from "@/lib/prefs.server";
import { certificateCode, courseProgress } from "@/lib/learn/progress";
import { COURSE } from "@/lib/learn/course";
import { siteUrl } from "@/lib/telegram";
import { BackLink } from "@/components/learn/BackLink";
import { PrintButton } from "@/components/learn/PrintButton";
import { Certificate } from "@/components/learn/Certificate";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const { t } = await getViewer();
  return { title: t("Гэрчилгээ", "Certificate") };
}

/** The site's address without the scheme, for the line on the certificate saying where it can be checked. */
async function siteHost(): Promise<string> {
  const site = siteUrl();
  if (site) return site.replace(/^https?:\/\//, "");
  return (await headers()).get("host") ?? "xau-analytics";
}

/** The course certificate, once every lesson is passed: the member's name, the date, the chapters, a number. */
export default async function CertificatePage() {
  const user = await requireUser();
  const v = await getViewer();
  const { t } = v;
  const p = await courseProgress(user.id);
  if (!p.complete || !p.finishedAt) {
    return (
      <div className="mx-auto max-w-2xl space-y-5">
        <BackLink href="/learn" label={t("Сургалт", "Course")} />
        <section className="card">
          <h1 className="card-title">{t("Гэрчилгээ хараахан бэлэн биш", "The certificate is not earned yet")}</h1>
          <p className="mt-2 text-sm leading-relaxed text-zinc-400">{t(`Бүх ${p.total} хичээлийн шалгалтыг тэнцвэл гэрчилгээ нээгдэнэ. Одоо ${p.passed}/${p.total}.`, `It opens once every one of the ${p.total} lesson quizzes is passed. Now ${p.passed}/${p.total}.`)}</p>
          <Link href="/learn" className="btn mt-4">{t("Сургалтаа үргэлжлүүлэх", "Continue the course")}</Link>
        </section>
      </div>
    );
  }
  const code = certificateCode(user.id);
  const [y, m, d] = v.date(p.finishedAt).split("-");
  const date = y && m && d ? `${y} оны ${Number(m)} сарын ${Number(d)}` : v.date(p.finishedAt);
  return (
    <div className="mx-auto max-w-5xl space-y-5">
      {/* On paper only the certificate prints, filling an A4 sheet laid sideways. */}
      <style>{`@media print { @page { size: A4 landscape; margin: 0; } body * { visibility: hidden !important; } .cert-sheet, .cert-sheet * { visibility: visible !important; } .cert-sheet { position: fixed; inset: 0; margin: 0; border: 0; box-shadow: none; border-radius: 0; } }`}</style>
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <BackLink href="/learn" label={t("Сургалт", "Course")} />
        <PrintButton />
      </div>
      <div className="cert-sheet overflow-hidden rounded-xl shadow-2xl ring-1 ring-black/10">
        <Certificate name={user.name} date={date} code={code} lessons={p.total} chapters={COURSE.map((c) => c.title)} verify={`${await siteHost()}/verify/${code}`} />
      </div>
      <p className="no-print text-sm leading-relaxed text-zinc-400">
        {t("“Хэвлэх / PDF хадгалах” дарж хэвлэгчээр A4 хэвтээгээр хэвлэх эсвэл PDF болгон хадгална. Гэрчилгээний дугаараар хэн ч жинхэнэ эсэхийг сайт дээр шалгаж болно.", "Use “Print / save as PDF” to print on A4 landscape or keep a PDF. Anyone can check the certificate is real on the site by its number.")}
      </p>
    </div>
  );
}
