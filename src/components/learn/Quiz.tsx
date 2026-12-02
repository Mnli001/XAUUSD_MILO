"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { optionOrder, type PublicQuestion, type QuizResult } from "@/lib/learn/course";
import { useT } from "../PrefsProvider";

/**
 * A lesson's quiz: pick one answer per question, check them all at once. The page holds no answers: the server grades,
 * keeps the best score and only then sends back the key and the reasons, shown under every question. Options appear
 * in a fixed shuffled order (optionOrder); what is sent is always the option's own index. Passing opens the next lesson.
 */
export function Quiz({ lessonId, questions, submit, next, passPct, best }: {
  lessonId: string;
  questions: PublicQuestion[];
  submit: (lessonId: string, answers: number[]) => Promise<QuizResult | null>;
  next: { href: string; title: string } | null;
  passPct: number;
  best: { best: number; total: number; passed: boolean } | null;
}) {
  const t = useT();
  const [answers, setAnswers] = useState<(number | null)[]>(() => questions.map(() => null));
  const [grade, setGrade] = useState<QuizResult | null>(null);
  const [missing, setMissing] = useState(false);
  const [pending, start] = useTransition();

  const check = () => {
    if (answers.some((a) => a === null)) { setMissing(true); return; }
    setMissing(false);
    start(async () => setGrade(await submit(lessonId, answers.map((a) => a ?? -1))));
  };
  const retry = () => { setAnswers(questions.map(() => null)); setGrade(null); };

  return (
    <section className="card" aria-labelledby="quiz-h">
      <h2 id="quiz-h" className="text-[21px] font-semibold text-zinc-50">{t("Шалгалт", "Quiz")}</h2>
      <p className="mt-1 text-sm text-zinc-400">
        {t(`${questions.length} асуулт. ${passPct}%-иас дээш зөв хариулбал хичээл дууссанд тооцогдоно.`, `${questions.length} questions. Get ${passPct}% or more right to finish the lesson.`)}
        {best && <> {t("Таны хамгийн сайн дүн", "Your best")}: <span className={best.passed ? "text-emerald-400" : "text-zinc-200"}>{best.best}/{best.total}</span>.</>}
      </p>
      <ol className="mt-5 space-y-6">
        {questions.map((q, qi) => {
          const ok = grade?.correct[qi];
          return (
            <li key={qi}>
              <fieldset disabled={!!grade}>
                <legend className="text-[16px] font-semibold leading-snug text-zinc-100">{qi + 1}. {q.q}</legend>
                <div className="mt-2.5 space-y-2">
                  {optionOrder(`${lessonId}:${qi}`, q.options.length).map((oi) => {
                    const o = q.options[oi];
                    const picked = answers[qi] === oi;
                    const tone = grade ? (oi === grade.key[qi] ? "border-emerald-400/60 bg-emerald-400/10" : picked ? "border-red-400/60 bg-red-400/10" : "border-zinc-700/60") : picked ? "border-amber-300/70 bg-amber-300/10" : "border-zinc-700/60 hover:border-zinc-500";
                    return (
                      <label key={oi} className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-[14px] border px-3.5 py-2.5 text-[15px] text-zinc-200 transition-colors ${tone}`}>
                        <input type="radio" name={`q${qi}`} checked={picked} onChange={() => setAnswers((a) => a.map((x, i) => (i === qi ? oi : x)))} className="h-4 w-4 accent-amber-500" />
                        {o}
                      </label>
                    );
                  })}
                </div>
              </fieldset>
              {grade && (
                <p className={`mt-2 text-sm leading-relaxed ${ok ? "text-emerald-300" : "text-red-300"}`}>
                  <span className="font-bold">{ok ? t("Зөв. ", "Right. ") : t("Буруу. ", "Wrong. ")}</span><span className="text-zinc-300">{grade.why[qi]}</span>
                </p>
              )}
            </li>
          );
        })}
      </ol>
      {missing && <p role="alert" className="mt-4 text-sm text-red-300">{t("Бүх асуултад хариулаад дараа нь шалгана уу.", "Answer every question, then check.")}</p>}
      {!grade ? (
        <button type="button" onClick={check} disabled={pending} className="btn mt-5">{pending ? t("Шалгаж байна…", "Checking…") : t("Хариугаа шалгах", "Check my answers")}</button>
      ) : (
        <div role="status" className={`mt-6 rounded-[18px] border p-4 ${grade.passed ? "border-emerald-400/40 bg-emerald-400/5" : "border-amber-300/40 bg-amber-300/5"}`}>
          <p className="text-[17px] font-semibold text-zinc-50">{grade.score}/{grade.total} {t("зөв", "right")} · {grade.passed ? t("Хичээл дууслаа!", "Lesson done!") : t(`Дахиад оролдоорой: ${passPct}% хэрэгтэй.`, `Try again: ${passPct}% needed.`)}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {grade.passed && next && <Link href={next.href} className="btn">{t("Дараагийн хичээл", "Next lesson")}: {next.title}</Link>}
            {grade.passed && !next && <Link href="/learn" className="btn">{t("Сургалт руу буцах", "Back to the course")}</Link>}
            <button type="button" onClick={retry} className="btn-ghost">{t("Дахин өгөх", "Try again")}</button>
          </div>
        </div>
      )}
    </section>
  );
}
