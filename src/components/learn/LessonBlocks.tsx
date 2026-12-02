import Link from "next/link";
import type { ReactNode } from "react";
import type { Block } from "@/lib/learn/types";
import { FIGURES } from "./figures";

type T = (mn: string, en: string) => string;

/** **bold** inside lesson text. */
function rich(text: string): ReactNode[] {
  return text.split("**").map((part, i) => (i % 2 ? <strong key={i} className="font-semibold text-zinc-50">{part}</strong> : part));
}
/** A block's text: blank lines are paragraphs, single newlines are line breaks. */
function Paras({ text, className = "" }: { text: string; className?: string }) {
  return <>{text.split("\n\n").map((para, i) => (
    <p key={i} className={`${className} ${i ? "mt-3" : ""}`}>{para.split("\n").map((line, j) => <span key={j}>{j ? <br /> : null}{rich(line)}</span>)}</p>
  ))}</>;
}

/** Draws a lesson's blocks in order. Kept to a readable line length, in a larger type than the rest of the site. */
export function LessonBlocks({ blocks, t }: { blocks: Block[]; t: T }) {
  return (
    <div className="space-y-5 text-[16px] leading-[1.75] text-zinc-300 sm:text-[17px]">
      {blocks.map((b, i) => {
        switch (b.t) {
          case "p": return <div key={i}><Paras text={b.text} /></div>;
          case "h": return <h2 key={i} className="pt-4 text-[21px] font-semibold leading-snug text-zinc-50 sm:text-[23px]">{b.text}</h2>;
          case "term": return (
            <section key={i} className="rounded-[20px] border p-4 sm:p-5" style={{ borderColor: "var(--hairline-gold)", background: "rgb(217 181 102 / 0.06)" }}>
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span lang="en" className="text-[22px] font-bold text-amber-300 sm:text-[24px]">{b.en}</span>
                {b.say && <span className="text-sm text-zinc-500">{t("уншлага", "say")}: {b.say}</span>}
              </div>
              <p className="mt-0.5 text-[15px] font-semibold text-zinc-100">{b.mn}</p>
              <div className="mt-2"><Paras text={b.text} /></div>
            </section>
          );
          case "example": return (
            <section key={i} className="rounded-[18px] border border-zinc-700/60 bg-zinc-800/40 p-4 sm:p-5">
              <p className="text-sm font-bold text-zinc-100">{b.title ?? t("Жишээ", "Example")}</p>
              <ul className="mt-2 space-y-1.5 tabular-nums">{b.lines.map((l, j) => <li key={j}>{rich(l)}</li>)}</ul>
            </section>
          );
          case "tip": return (
            <aside key={i} className="rounded-[18px] border border-emerald-400/30 bg-emerald-400/5 p-4 sm:p-5">
              <p className="text-sm font-bold text-emerald-300">{t("Санаж аваарай", "Remember")}</p>
              <div className="mt-1.5"><Paras text={b.text} /></div>
            </aside>
          );
          case "warn": return (
            <aside key={i} className="rounded-[18px] border border-red-400/35 bg-red-400/5 p-4 sm:p-5">
              <p className="text-sm font-bold text-red-300">{t("Анхаар", "Careful")}</p>
              <div className="mt-1.5"><Paras text={b.text} /></div>
            </aside>
          );
          case "list": {
            const L = b.ordered ? "ol" : "ul";
            return <L key={i} className={`space-y-2 pl-5 ${b.ordered ? "list-decimal" : "list-disc"} marker:text-amber-300`}>{b.items.map((it, j) => <li key={j}>{rich(it)}</li>)}</L>;
          }
          case "fig": {
            const F = FIGURES[b.id];
            return F ? (
              <figure key={i} className="rounded-[20px] border border-zinc-700/50 bg-zinc-900/40 p-3 sm:p-5">
                <div className="flex justify-center"><F /></div>
                <figcaption className="mt-2 text-center text-sm text-zinc-500">{b.caption}</figcaption>
              </figure>
            ) : null;
          }
          case "practice": return (
            <section key={i} className="glass-banner">
              <p className="text-sm font-bold text-amber-300">{t("Дадлага", "Practice")}</p>
              <div className="mt-1.5"><Paras text={b.text} /></div>
              <Link href={b.href} className="btn mt-3">{b.cta}</Link>
            </section>
          );
        }
      })}
    </div>
  );
}
