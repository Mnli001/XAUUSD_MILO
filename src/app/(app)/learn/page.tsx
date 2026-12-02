import { BackLink } from "@/components/learn/BackLink";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { hasAccess } from "@/lib/access";
import { COURSE, lessonLocked } from "@/lib/learn/course";
import { courseProgress } from "@/lib/learn/progress";
import { getT, getViewer } from "@/lib/prefs.server";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const t = await getT();
  return { title: t("Сургалт", "Course") };
}

/** The course's front page: ten chapters, each lesson with a tick once its quiz is passed. */
export default async function LearnPage() {
  const user = await requireUser();
  const { t } = await getViewer();
  const paid = hasAccess(user, new Date());
  const p = await courseProgress(user.id);
  const written = p.total;
  const firstOpen = COURSE.flatMap((c) => (lessonLocked(c, paid) ? [] : c.lessons)).find((l) => !p.lessons[l.id]?.passed);
  return (
    <div className="reveal space-y-5 sm:space-y-7">
      <header>
        <BackLink href="/today" label={t("Нүүр хуудас", "Home")} />
        <h1 className="page-title mt-1">{t("Сургалт", "Course")}</h1>
        <p className="page-lede mt-3">{t("Алтны арилжааг тэгээс нь, ойлгомжтой монгол хэлээр, жишээ, зурагтай заана. Хичээл бүрийн төгсгөлд богино шалгалт байгаа. Шалгалтаа давбал хичээлд ✓ тэмдэг гарна.", "Gold trading from zero, with examples and drawings (lessons are in Mongolian). Each lesson ends with a short quiz; pass it and the lesson gets a ✓.")}</p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          {firstOpen && <Link href={`/learn/${firstOpen.id}`} className="btn">{p.passed ? t("Үргэлжлүүлэх", "Continue") : t("Эхлэх", "Start")}: {firstOpen.title}</Link>}
          <span className="text-sm text-zinc-400 tabular-nums">{t(`${p.passed}/${written} хичээл дууссан`, `${p.passed}/${written} lessons done`)}</span>
        </div>
      </header>

      <section className={`card ${p.complete ? "border-amber-400/40" : ""}`} aria-labelledby="cert-h">
        <h2 id="cert-h" className="card-title">{t("Гэрчилгээ", "Certificate")}</h2>
        {p.complete ? (
          <>
            <p className="mt-1 text-sm leading-relaxed text-zinc-300">{t("Баяр хүргэе! Та бүх хичээл ба эцсийн шалгалтыг тэнцлээ.", "Congratulations! You passed every lesson and the final exam.")}</p>
            <Link href="/learn/certificate" className="btn mt-3">{t("Гэрчилгээгээ нээх", "Open your certificate")}</Link>
          </>
        ) : (
          <p className="mt-1 text-sm leading-relaxed text-zinc-400">
            {t(`Бүх ${p.total} хичээлийн шалгалт (8–9-р бүлэг ба эцсийн шалгалт орно)-ыг тэнцвэл гэрчилгээ авна. Үлдсэн: ${p.total - p.passed}.`, `Pass every one of the ${p.total} lesson quizzes (chapters 8–9 and the final exam included) to earn the certificate. Left: ${p.total - p.passed}.`)}
          </p>
        )}
      </section>

      <ol className="space-y-4">
        {COURSE.map((c) => {
          const locked = lessonLocked(c, paid);
          const prog = p.chapters[c.n];
          const pct = prog.total ? Math.round((prog.passed / prog.total) * 100) : 0;
          return (
            <li key={c.n} className="card" aria-labelledby={`ch${c.n}`}>
              <div className="flex flex-wrap items-start gap-x-3 gap-y-1">
                <span className="text-sm font-bold text-amber-300 tabular-nums">{t(`${c.n}-р бүлэг`, `Chapter ${c.n}`)}</span>
                {c.paid && <span className="glass-pill text-amber-300">{locked ? t("Багцтай хүнд", "With a plan") : t("Багц", "Plan")}</span>}
                {!c.lessons.length && <span className="glass-pill text-zinc-400">{t("Удахгүй", "Coming soon")}</span>}
              </div>
              <h2 id={`ch${c.n}`} className="mt-1 text-[20px] font-semibold text-zinc-50">{c.title}</h2>
              <p className="mt-1 text-sm leading-relaxed text-zinc-400">{c.lede}</p>
              {c.lessons.length > 0 && (
                <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={t(`${c.n}-р бүлгийн явц`, `Chapter ${c.n} progress`)}>
                  <div className="h-full rounded-full bg-amber-300" style={{ width: `${pct}%` }} />
                </div>
              )}
              <ul className="mt-3 divide-y" style={{ borderColor: "var(--hairline)" }}>
                {c.lessons.map((l) => {
                  const done = p.lessons[l.id]?.passed;
                  return (
                    <li key={l.id}>
                      {locked ? (
                        <span className="flex min-h-11 items-center gap-3 py-2 text-[15px] text-zinc-500">🔒 {l.title}</span>
                      ) : (
                        <Link href={`/learn/${l.id}`} className="flex min-h-11 items-center gap-3 py-2 text-[15px] text-zinc-200 hover:text-zinc-50">
                          <span aria-hidden className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${done ? "bg-emerald-500/20 text-emerald-300" : "bg-zinc-500/15 text-zinc-400"}`}>{done ? "✓" : l.id.split("-")[1]}</span>
                          <span className="min-w-0 flex-1">{l.title}<span className="sr-only">{done ? t(" (дууссан)", " (done)") : ""}</span></span>
                          <span className="shrink-0 text-xs text-zinc-500 tabular-nums">{t(`${l.minutes} мин`, `${l.minutes} min`)}</span>
                        </Link>
                      )}
                    </li>
                  );
                })}
                {!c.lessons.length && c.planned?.map((title, i) => (
                  <li key={i} className="flex min-h-10 items-center gap-3 py-2 text-[15px] text-zinc-500">
                    <span aria-hidden className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-zinc-500/10 text-xs">{i + 1}</span>{title}
                  </li>
                ))}
              </ul>
              {locked && c.lessons.length > 0 && <Link href="/plans" className="btn-ghost mt-3">{t("Багц сонгох", "Choose a plan")}</Link>}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
