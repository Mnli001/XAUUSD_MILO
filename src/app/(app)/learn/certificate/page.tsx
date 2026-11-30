// i18n-content: mn-only — the certificate is the course's, written for Mongolian learners; the page chrome around it is bilingual.
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getViewer } from "@/lib/prefs.server";
import { certificateCode, courseProgress } from "@/lib/learn/progress";
import { COURSE } from "@/lib/learn/course";
import { BackLink } from "@/components/learn/BackLink";
import { PrintButton } from "@/components/learn/PrintButton";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const { t } = await getViewer();
  return { title: t("Гэрчилгээ", "Certificate") };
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
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <BackLink href="/learn" label={t("Сургалт", "Course")} />
        <PrintButton />
      </div>
      <article className="rounded-[28px] border-2 border-amber-400/50 p-6 text-center sm:p-12" style={{ background: "linear-gradient(160deg, rgb(217 181 102 / 0.12), transparent 60%), var(--panel-bg)" }} aria-labelledby="cert-title">
        <p className="text-sm font-semibold text-amber-300">XAU Analytics</p>
        <h1 id="cert-title" className="font-display mt-3 text-[34px] leading-tight text-zinc-50 sm:text-[46px]">Гэрчилгээ</h1>
        <p className="mt-6 text-sm text-zinc-400">Энэхүү гэрчилгээг</p>
        <p className="font-display mt-2 text-[28px] text-amber-200 sm:text-[36px]">{user.name}</p>
        <p className="mx-auto mt-4 max-w-[46ch] text-[15px] leading-relaxed text-zinc-300">
          алтны (XAUUSD) арилжааны 10 бүлэг, {p.total} хичээлийн сургалтыг бүрэн үзэж, хичээл бүрийн болон эцсийн шалгалтыг амжилттай тэнцсэнийг гэрчилж олгов.
        </p>
        <ul className="mx-auto mt-6 grid max-w-xl gap-x-6 gap-y-1 text-left text-sm text-zinc-400 sm:grid-cols-2">
          {COURSE.map((c) => <li key={c.n}><span className="text-amber-300 tabular-nums">{c.n}.</span> {c.title}</li>)}
        </ul>
        <div className="mt-8 flex flex-wrap justify-center gap-x-10 gap-y-2 text-sm text-zinc-400">
          <span>Огноо: <span className="text-zinc-200 tabular-nums">{v.date(p.finishedAt)}</span></span>
          <span>Дугаар: <span className="text-zinc-200 tabular-nums">{certificateCode(user.id)}</span></span>
        </div>
        <p className="mt-8 text-xs leading-relaxed text-zinc-500">Энэ гэрчилгээ нь сургалтын мэдлэгийг гэрчилнэ. Санхүүгийн мэргэжлийн лиценз биш, арилжааны ашгийн баталгаа биш.</p>
      </article>
    </div>
  );
}
