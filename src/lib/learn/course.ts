// i18n-content: mn-only — the course is written for Mongolian beginners; its lessons, titles and drawings are not translated.
import type { Chapter, Lesson } from "./types";
import { CH1 } from "./ch1";

/** A quiz passes at this share of right answers. */
export const PASS_PCT = 80;

/**
 * The whole course. Chapters 1–7 and 10 are free for every member; 8 and 9 (the site's own strategy and the robot)
 * open with a plan. A chapter without lessons yet shows its planned lesson titles as "coming soon".
 */
export const COURSE: Chapter[] = [
  CH1,
  {
    n: 2, title: "Алтны зах зээл", paid: false, lessons: [],
    lede: "Алт гэж юу вэ, яагаад үнэ нь өсөж буурдаг вэ, хэзээ арилжаалагддаг вэ.",
    planned: ["Алт гэж юу вэ, яагаад арилжаалдаг вэ", "Алтны үнийг юу хөдөлгөдөг вэ", "Арилжааны цаг ба сешнүүд", "Аль цагт хөдөлгөөн их байдаг вэ"],
  },
  {
    n: 3, title: "Брокер ба MT5", paid: false, lessons: [],
    lede: "Брокер сонгох, MT5 суулгах, анхны арилжаагаа нээх.",
    planned: ["Брокер сонгох", "MT5 суулгах, данс холбох", "MT5 дээр арилжаа нээх, хаах", "Hedging ба netting данс"],
  },
  {
    n: 4, title: "Chart унших", paid: false, lessons: [],
    lede: "Лаа, timeframe, trend, түвшин, breakout.",
    planned: ["Лаа ба timeframe", "Trend", "Support ба Resistance", "Breakout ба худал breakout"],
  },
  {
    n: 5, title: "Индикатор", paid: false, lessons: [],
    lede: "EMA, ATR, RSI — юуг хэмждэг, хэрхэн ашиглах вэ.",
    planned: ["Moving Average (EMA)", "ATR", "RSI", "Олон индикатор яагаад муу вэ"],
  },
  {
    n: 6, title: "Эрсдэлийн менежмент", paid: false, lessons: [],
    lede: "Хамгийн чухал бүлэг: хэдийг эрсдэлд оруулах, lot тооцох, урт хугацаанд амьд үлдэх.",
    planned: ["Нэг арилжаанд хэдийг эрсдэлд оруулах вэ", "R ба R:R", "Lot тооцох", "Win rate ба R:R", "Уналтаас сэргэх математик", "Өдрийн алдагдлын хязгаар"],
  },
  {
    n: 7, title: "Мэдээ ба макро", paid: false, lessons: [],
    lede: "NFP, CPI, FOMC болон мэдээний үеэр алт хэрхэн хөдөлдөг вэ.",
    planned: ["NFP, CPI, FOMC гэж юу вэ", "Мэдээний үеэр алт хэрхэн хөдөлдөг вэ", "Мэдээний үеэр яагаад арилжаа хийхгүй байх вэ", "Мэдээний календарь ба Макро хуудас"],
  },
  {
    n: 8, title: "Манай setup стратеги", paid: true, lessons: [],
    lede: "Сешний хүрээний breakout: дүрэм, түвшин, юу хүлээх вэ.",
    planned: ["Сешний хүрээний breakout", "Trend шүүлтүүр, орох үнэ, stop, target", "Бид юуг туршаад хаясан бэ", "Backtest ба бодит бүртгэл", "Юу хүлээх вэ"],
  },
  {
    n: 9, title: "Робот ба автоматжуулалт", paid: true, lessons: [],
    lede: "XauBot хэрхэн ажилладаг, суулгах, тохируулах, хамгаалалт.",
    planned: ["XauBot хэрхэн ажилладаг вэ", "Суулгах, токен, эрсдэл", "Хамгаалалт", "Demo-оос жинхэнэ данс руу, VPS"],
  },
  {
    n: 10, title: "Сэтгэл зүй ба журнал", paid: false, lessons: [],
    lede: "FOMO, сахилга бат, журнал, demo-оос жинхэнэ данс руу шилжих зам.",
    planned: ["FOMO, revenge trading, overtrading", "Сахилга бат ба төлөвлөгөө", "Журнал хөтлөх", "Demo → жижиг данс → өсгөх"],
  },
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
