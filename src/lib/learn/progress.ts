import { createHash } from "node:crypto";
import { and, eq, inArray, sql } from "drizzle-orm";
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
  /** Lessons in the whole course. */
  total: number;
  /** Every lesson passed (the paid chapters and the final exam included): the certificate is earned. */
  complete: boolean;
  /** When the last lesson was passed, once complete. */
  finishedAt: Date | null;
};

export async function courseProgress(userId: string): Promise<CourseProgress> {
  const rows = await db.select().from(schema.lessonProgress).where(eq(schema.lessonProgress.userId, userId));
  const lessons: CourseProgress["lessons"] = {};
  const at = new Map<string, Date>();
  for (const r of rows) { lessons[r.lessonId] = { best: r.best, total: r.total, passed: r.passed }; at.set(r.lessonId, r.updatedAt); }
  const chapters: CourseProgress["chapters"] = {};
  let passed = 0, total = 0, last = 0;
  for (const c of COURSE) {
    const done = c.lessons.filter((l) => lessons[l.id]?.passed);
    chapters[c.n] = { passed: done.length, total: c.lessons.length };
    passed += done.length;
    total += c.lessons.length;
    for (const l of done) last = Math.max(last, at.get(l.id)?.getTime() ?? 0);
  }
  const complete = total > 0 && passed === total;
  return { lessons, chapters, passed, total, complete, finishedAt: complete ? new Date(last) : null };
}

/** The certificate's number: the same for a member every time, made from their id (nothing to store). */
export const certificateCode = (userId: string) =>
  `XAU-${createHash("sha256").update(`xau-course:${userId}`).digest("hex").slice(0, 8).toUpperCase()}`;

/**
 * Who a certificate number belongs to, for anyone checking it: the member's name and the day they finished, or
 * null when no member who has finished the whole course has this number.
 */
export async function findCertificate(code: string): Promise<{ name: string; finishedAt: Date } | null> {
  const want = code.trim().toUpperCase();
  if (!/^XAU-[0-9A-F]{8}$/.test(want)) return null;
  const ids = COURSE.flatMap((c) => c.lessons.map((l) => l.id));
  if (!ids.length) return null;
  const t = schema.lessonProgress;
  const done = await db.select({ userId: t.userId, finishedAt: sql<Date>`max(${t.updatedAt})` }).from(t)
    .where(and(eq(t.passed, true), inArray(t.lessonId, ids)))
    .groupBy(t.userId)
    .having(sql`count(distinct ${t.lessonId}) = ${ids.length}`);
  const hit = done.find((r) => certificateCode(r.userId) === want);
  if (!hit) return null;
  const [u] = await db.select({ name: schema.users.name }).from(schema.users).where(eq(schema.users.id, hit.userId));
  return u ? { name: u.name, finishedAt: new Date(hit.finishedAt) } : null;
}
