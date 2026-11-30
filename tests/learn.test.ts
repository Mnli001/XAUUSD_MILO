import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { COURSE, PASS_PCT, chapterOf, findLesson, gradeQuiz, lessonLocked, nextLesson } from "@/lib/learn/course";
import { certificateCode, courseProgress, saveQuizResult } from "@/lib/learn/progress";
import { resetDb } from "./helpers/db";
import { makeUser } from "./helpers/users";

test("the course has ten chapters; 8 and 9 are for plan holders", () => {
  expect(COURSE.map((c) => c.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  expect(COURSE.filter((c) => c.paid).map((c) => c.n)).toEqual([8, 9]);
});

test("every written lesson is whole: unique id, blocks, and a quiz whose answers exist", () => {
  const ids = new Set<string>();
  for (const c of COURSE) for (const l of c.lessons) {
    expect(ids.has(l.id)).toBe(false);
    ids.add(l.id);
    expect(l.id.startsWith(`${c.n}-`)).toBe(true);
    expect(l.blocks.length).toBeGreaterThan(5);
    expect(l.quiz.length).toBeGreaterThanOrEqual(3);
    for (const q of l.quiz) {
      expect(q.answer).toBeGreaterThanOrEqual(0);
      expect(q.answer).toBeLessThan(q.options.length);
      expect(q.why.length).toBeGreaterThan(10);
    }
  }
  expect(COURSE[0].lessons.length).toBeGreaterThanOrEqual(5); // chapter 1 is written in full
  for (const c of COURSE) expect(c.lessons.length, `chapter ${c.n}`).toBeGreaterThanOrEqual(4); // every chapter is written
  expect(findLesson("10-5")?.quiz.length).toBe(15); // the final exam
});

test("every drawing a lesson names exists", async () => {
  const { FIGURES } = await import("@/components/learn/figures");
  for (const c of COURSE) for (const l of c.lessons) for (const b of l.blocks) if (b.t === "fig") expect(FIGURES[b.id], `${l.id}: ${b.id}`).toBeDefined();
});

test("a quiz is graded on the server's answers; 80% passes", () => {
  const l = COURSE[0].lessons[0];
  const right = l.quiz.map((q) => q.answer);
  expect(gradeQuiz(l, right)).toMatchObject({ score: l.quiz.length, total: l.quiz.length, passed: true });
  const wrong = l.quiz.map((q) => (q.answer + 1) % q.options.length);
  expect(gradeQuiz(l, wrong)).toMatchObject({ score: 0, passed: false });
  expect(gradeQuiz(l, wrong).correct.every((x) => !x)).toBe(true);
  expect(PASS_PCT).toBe(80);
  expect(gradeQuiz(l, [])).toMatchObject({ score: 0, passed: false }); // unanswered is wrong
});

test("lessons are found by id, belong to a chapter, and lead to the next one", () => {
  const first = COURSE[0].lessons[0];
  expect(findLesson(first.id)).toBe(first);
  expect(findLesson("99-1")).toBeNull();
  expect(chapterOf(first.id)?.n).toBe(1);
  expect(nextLesson(first.id)?.id).toBe(COURSE[0].lessons[1].id);
  const last = COURSE[0].lessons.at(-1)!;
  expect(nextLesson(last.id)?.id ?? null).toBe(COURSE.slice(1).flatMap((c) => c.lessons)[0]?.id ?? null);
});

test("a paid chapter is locked without a plan", () => {
  const paidCh = COURSE.find((c) => c.paid)!;
  expect(lessonLocked(paidCh, false)).toBe(true);
  expect(lessonLocked(paidCh, true)).toBe(false);
  expect(lessonLocked(COURSE[0], false)).toBe(false);
});

describe("progress", () => {
  beforeEach(resetDb);
  test("the best score is kept, and chapters show how much is passed", async () => {
    const u = await makeUser("s@x.mn");
    const [a, b] = COURSE[0].lessons;
    await saveQuizResult(u.id, a.id, 2, a.quiz.length);
    await saveQuizResult(u.id, a.id, a.quiz.length, a.quiz.length);
    await saveQuizResult(u.id, a.id, 1, a.quiz.length); // a worse try later does not undo the pass
    await saveQuizResult(u.id, b.id, 1, b.quiz.length);
    const p = await courseProgress(u.id);
    expect(p.lessons[a.id]).toMatchObject({ best: a.quiz.length, passed: true });
    expect(p.lessons[b.id]).toMatchObject({ best: 1, passed: false });
    expect(p.chapters[1]).toEqual({ passed: 1, total: COURSE[0].lessons.length });
    expect(p.passed).toBe(1);
    const rows = await db.execute(sql`SELECT count(*)::int AS n FROM lesson_progress`);
    expect((rows.rows[0] as { n: number }).n).toBe(2);
  });

  test("the course is complete only when every lesson is passed, dated by the last pass", async () => {
    const u = await makeUser("c@x.mn");
    const all = COURSE.flatMap((c) => c.lessons);
    const t0 = new Date("2026-12-01T00:00:00Z");
    for (const [i, l] of all.slice(0, -1).entries()) await saveQuizResult(u.id, l.id, l.quiz.length, l.quiz.length, new Date(t0.getTime() + i * 60e3));
    let p = await courseProgress(u.id);
    expect(p).toMatchObject({ complete: false, finishedAt: null, total: all.length, passed: all.length - 1 });
    const last = all.at(-1)!;
    const done = new Date("2026-12-20T10:00:00Z");
    await saveQuizResult(u.id, last.id, last.quiz.length, last.quiz.length, done);
    p = await courseProgress(u.id);
    expect(p).toMatchObject({ complete: true, finishedAt: done, passed: all.length });
  });
});

test("a certificate number is the same for a member every time, and differs between members", () => {
  expect(certificateCode("user-a")).toMatch(/^XAU-[0-9A-F]{8}$/);
  expect(certificateCode("user-a")).toBe(certificateCode("user-a"));
  expect(certificateCode("user-b")).not.toBe(certificateCode("user-a"));
});
