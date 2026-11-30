// i18n-content: mn-only — the course is written for Mongolian beginners; its lessons, titles and drawings are not translated.
import type { Chapter, Lesson } from "./types";
import { CH1 } from "./ch1";
import { CH2 } from "./ch2";
import { CH3 } from "./ch3";
import { CH4 } from "./ch4";
import { CH5 } from "./ch5";
import { CH6 } from "./ch6";
import { CH7 } from "./ch7";
import { CH8 } from "./ch8";
import { CH9 } from "./ch9";
import { CH10 } from "./ch10";

/** A quiz passes at this share of right answers. */
export const PASS_PCT = 80;

/**
 * The whole course. Chapters 1–7 and 10 are free for every member; 8 and 9 (the site's own strategy and the robot)
 * open with a plan. A chapter without lessons yet shows its planned lesson titles as "coming soon".
 */
export const COURSE: Chapter[] = [
  CH1,
  CH2,
  CH3,
  CH4,
  CH5,
  CH6,
  CH7,
  CH8,
  CH9,
  CH10,
];

const ALL: Lesson[] = COURSE.flatMap((c) => c.lessons);

export const findLesson = (id: string): Lesson | null => ALL.find((l) => l.id === id) ?? null;
export const chapterOf = (id: string): Chapter | null => COURSE.find((c) => c.lessons.some((l) => l.id === id)) ?? null;
export const nextLesson = (id: string): Lesson | null => { const i = ALL.findIndex((l) => l.id === id); return i >= 0 ? ALL[i + 1] ?? null : null; };
export const prevLesson = (id: string): Lesson | null => { const i = ALL.findIndex((l) => l.id === id); return i > 0 ? ALL[i - 1] : null; };
export const lessonLocked = (c: Chapter, paid: boolean) => c.paid && !paid;

export type Grade = { score: number; total: number; passed: boolean; correct: boolean[] };

/** Grades answers (option indexes, in question order) against the lesson's own answers; a missing answer is wrong. */
export function gradeQuiz(l: Lesson, answers: readonly number[]): Grade {
  const correct = l.quiz.map((q, i) => answers[i] === q.answer);
  const score = correct.filter(Boolean).length;
  return { score, total: l.quiz.length, passed: score * 100 >= PASS_PCT * l.quiz.length, correct };
}

/** A question as the lesson page may hold it: no answer, no explanation (those come back only after checking). */
export type PublicQuestion = { q: string; options: string[] };
export const publicQuiz = (l: Lesson): PublicQuestion[] => l.quiz.map(({ q, options }) => ({ q, options }));

/** The grade, with the answer key and the reasons, for after the answers are checked. */
export type QuizResult = Grade & { key: number[]; why: string[] };
export const checkQuiz = (l: Lesson, answers: readonly number[]): QuizResult =>
  ({ ...gradeQuiz(l, answers), key: l.quiz.map((q) => q.answer), why: l.quiz.map((q) => q.why) });

/**
 * The order a question's options are shown in: a shuffle fixed by `seed` (lesson id and question number), the same
 * on the server and in the browser, so the right answer does not sit in the same place question after question.
 */
export function optionOrder(seed: string, n: number): number[] {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  const next = () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
  const order = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  return order;
}
