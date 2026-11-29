import { eq, sql } from "drizzle-orm";
import { db, schema } from "../db";
import { COURSE, PASS_PCT } from "./course";

/**
 * Keeps a quiz result: the best score of a lesson stays, and once passed it stays passed (a worse retry undoes
 * nothing).
 */
export async function saveQuizResult(userId: string, lessonId: string, score: number, total: number, now = new Date()): Promise<void> {
  const passed = total > 0 && score * 100 >= PASS_PCT * total;
  const t = schema.lessonProgress;
  await db.insert(t).values({ userId, lessonId, best: score, total, passed, updatedAt: now })
    .onConflictDoUpdate({
      target: [t.userId, t.lessonId],
      set: { best: sql`greatest(${t.best}, excluded.best)`, total: sql`excluded.total`, passed: sql`${t.passed} OR excluded.passed`, updatedAt: now },
    });
}

export type CourseProgress = {
  lessons: Record<string, { best: number; total: number; passed: boolean }>;
  chapters: Record<number, { passed: number; total: number }>;
  passed: number;
};

export async function courseProgress(userId: string): Promise<CourseProgress> {
  const rows = await db.select().from(schema.lessonProgress).where(eq(schema.lessonProgress.userId, userId));
  const lessons: CourseProgress["lessons"] = {};
  for (const r of rows) lessons[r.lessonId] = { best: r.best, total: r.total, passed: r.passed };
  const chapters: CourseProgress["chapters"] = {};
  let passed = 0;
  for (const c of COURSE) {
    const n = c.lessons.filter((l) => lessons[l.id]?.passed).length;
    chapters[c.n] = { passed: n, total: c.lessons.length };
    passed += n;
  }
  return { lessons, chapters, passed };
}
