import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { hasAccess } from "@/lib/access";
import { PASS_PCT, chapterOf, findLesson, lessonLocked, nextLesson, prevLesson } from "@/lib/learn/course";
import { courseProgress } from "@/lib/learn/progress";
import { submitQuizAction } from "@/lib/actions/learn";
import { LessonBlocks } from "@/components/learn/LessonBlocks";
import { Quiz } from "@/components/learn/Quiz";
import { getViewer } from "@/lib/prefs.server";

export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const l = findLesson((await params).id);
  const { t } = await getViewer();
  return { title: l ? l.title : t("Сургалт", "Course") };
}

/** One lesson: the text and drawings, then its quiz, then the way on. A plan-only chapter shows the plans instead. */
export default async function LessonPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const lesson = findLesson(id), chapter = chapterOf(id);
  if (!lesson || !chapter) notFound();
  const user = await requireUser();
  const { t } = await getViewer();
  const locked = lessonLocked(chapter, hasAccess(user, new Date()));
  const prev = prevLesson(id), next = nextLesson(id);
  const best = locked ? null : (await courseProgress(user.id)).lessons[id] ?? null;
  const pos = chapter.lessons.findIndex((l) => l.id === id) + 1;
  return (
    <article className="reveal mx-auto max-w-3xl space-y-6 sm:space-y-8">
      <header>
        <nav aria-label={t("Байршил", "Breadcrumb")} className="text-sm text-zinc-500">
          <Link href="/learn" className="hover:text-zinc-300">{t("Сургалт", "Course")}</Link> <span aria-hidden>›</span> {t(`${chapter.n}-р бүлэг`, `Chapter ${chapter.n}`)}: {chapter.title}
        </nav>
        <h1 className="mt-2 text-[28px] font-semibold leading-tight text-zinc-50 sm:text-[34px]">{lesson.title}</h1>
        <p className="mt-2 text-sm text-zinc-500 tabular-nums">{t(`Хичээл ${pos}/${chapter.lessons.length} · ~${lesson.minutes} минут унших`, `Lesson ${pos}/${chapter.lessons.length} · ~${lesson.minutes} min read`)}</p>
      </header>

      {locked ? (
        <section className="card">
          <p className="text-[16px] text-zinc-200">{t("Энэ бүлэг багцтай хэрэглэгчдэд нээлттэй.", "This chapter is open with a plan.")}</p>
          <Link href="/plans" className="btn mt-3">{t("Багц сонгох", "Choose a plan")}</Link>
        </section>
      ) : (
        <>
          <LessonBlocks blocks={lesson.blocks} t={t} />
          <Quiz lessonId={id} questions={lesson.quiz} submit={submitQuizAction} next={next ? { href: `/learn/${next.id}`, title: next.title } : null} passPct={PASS_PCT} best={best} />
        </>
      )}

      <nav aria-label={t("Хичээлүүд", "Lessons")} className="flex flex-wrap justify-between gap-3 border-t pt-5" style={{ borderColor: "var(--hairline)" }}>
        {prev ? <Link href={`/learn/${prev.id}`} className="btn-ghost">‹ {prev.title.split(":")[0]}</Link> : <span />}
        {next ? <Link href={`/learn/${next.id}`} className="btn-ghost">{next.title.split(":")[0]} ›</Link> : <Link href="/learn" className="btn-ghost">{t("Бүх бүлэг", "All chapters")}</Link>}
      </nav>
    </article>
  );
}
