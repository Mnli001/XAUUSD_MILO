"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "../auth";
import { hasAccess } from "../access";
import { chapterOf, checkQuiz, findLesson, lessonLocked, type QuizResult } from "../learn/course";
import { saveQuizResult } from "../learn/progress";

/** Grades a lesson's quiz on the server and keeps the best result. Null for an unknown or locked lesson. */
export async function submitQuizAction(lessonId: string, answers: number[]): Promise<QuizResult | null> {
  const user = await requireUser();
  const lesson = findLesson(lessonId), chapter = chapterOf(lessonId);
  if (!lesson || !chapter || lessonLocked(chapter, hasAccess(user, new Date()))) return null;
  const clean = Array.isArray(answers) ? answers.slice(0, lesson.quiz.length).map((a) => (Number.isInteger(a) ? a : -1)) : [];
  const g = checkQuiz(lesson, clean);
  await saveQuizResult(user.id, lesson.id, g.score, g.total);
  revalidatePath("/learn");
  return g;
}
