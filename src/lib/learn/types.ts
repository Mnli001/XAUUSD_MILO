/**
 * The course (Сургалт): ten chapters of lessons written for complete beginners, in Mongolian, with the English trading
 * words kept in English and explained. A lesson is a list of blocks the lesson page draws in order, and a short quiz.
 * Text may mark **bold** words; a blank line starts a new paragraph inside one block.
 */
export type Block =
  | { t: "p"; text: string }
  | { t: "h"; text: string }
  /** An English trading word: the word itself, how to say it, its Mongolian name and what it means. */
  | { t: "term"; en: string; say?: string; mn: string; text: string }
  | { t: "example"; title?: string; lines: string[] }
  | { t: "tip"; text: string }
  | { t: "warn"; text: string }
  | { t: "list"; items: string[]; ordered?: boolean }
  /** A drawing from components/learn/figures.tsx, by name. */
  | { t: "fig"; id: string; caption: string }
  /** Something to go and do on the site. */
  | { t: "practice"; text: string; href: string; cta: string };

export type Question = { q: string; options: string[]; answer: number; why: string };

export type Lesson = { id: string; title: string; minutes: number; blocks: Block[]; quiz: Question[] };

export type Chapter = {
  n: number;
  title: string;
  lede: string;
  /** Plan holders only (the site's own strategy and the robot). */
  paid: boolean;
  lessons: Lesson[];
  /** Lesson titles of a chapter not written yet, shown as "coming soon". */
  planned?: string[];
};
