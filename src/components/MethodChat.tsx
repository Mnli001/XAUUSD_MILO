"use client";
import { useEffect, useRef, useState } from "react";
import { useT } from "./PrefsProvider";

type Turn = { role: "user" | "assistant"; text: string };
/** The route's end-of-turn mark (app/api/method-chat/route.ts), followed by done | error | refusal. */
const END = "\u0004";
const MAX_CHARS = 1000;

/**
 * The "Таны арга барил" interview: the page's opening question, then one member message at a time to /api/method-chat,
 * whose reply streams in as it is written. `opening` is the first question; `initial` resumes an interview in progress.
 */
export function MethodChat({ opening, initial, finished }: { opening: string; initial: Turn[]; finished: boolean }) {
  const t = useT();
  const [turns, setTurns] = useState<Turn[]>(initial);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: "end", behavior: "smooth" }); }, [turns, busy]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const message = draft.trim();
    if (!message || busy) return;
    setBusy(true);
    setNotice(null);
    setDraft("");
    setTurns((ts) => [...ts, { role: "user", text: message }, { role: "assistant", text: "" }]);
    const reply = (text: string) => setTurns((ts) => [...ts.slice(0, -1), { role: "assistant", text }]);
    const fail = (why: string) => { setTurns((ts) => ts.slice(0, -2)); setDraft(message); setNotice(why); };
    try {
      const res = await fetch("/api/method-chat", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ message }) });
      if (!res.ok || !res.body) {
        const status = res.status;
        if (status === 503) fail(t("Энэ хэсэг удахгүй нээгдэнэ.", "This opens soon."));
        else if (status === 429) fail(t("Хэт олон мессеж илгээлээ. Нэг цагийн дараа үргэлжлүүлнэ үү.", "Too many messages. Please continue in an hour."));
        else if (status === 409) { setTurns([]); setDraft(message); setNotice(t("Ярилцлага хэт уртсаж хаагдлаа. Дахин эхлэхийн тулд мессежээ илгээнэ үү.", "The interview ran too long and was closed. Send your message to start again.")); }
        else fail(t("Илгээж чадсангүй. Дахин оролдоно уу.", "Could not send. Please try again."));
        return;
      }
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let text = "";
      for (;;) {
        const { value, done: over } = await reader.read();
        if (over) break;
        text += dec.decode(value, { stream: true });
        reply(text.split(END)[0]);
      }
      const [body, status = ""] = text.split(END);
      if (status === "error") fail(t("Хариу авч чадсангүй. Дахин илгээнэ үү.", "No reply came back. Please send again."));
      else if (status === "refusal") reply(t("Уучлаарай, энэ асуултад хариулж чадахгүй. Арилжааны арга барилынхаа талаар үргэлжлүүлье.", "Sorry, I can't answer that. Let's continue with how you trade."));
      else if (!body.trim()) reply("…");
      if (status === "done") setDone(true);
    } catch {
      fail(t("Сүлжээний алдаа. Дахин оролдоно уу.", "Network error. Please try again."));
    } finally {
      setBusy(false);
    }
  }

  const all: Turn[] = [{ role: "assistant", text: opening }, ...turns];
  const closed = done || (finished && turns.length === 0);
  return (
    <section className="card flex flex-col gap-4 p-4 sm:p-6" aria-label={t("Ярилцлага", "Interview")}>
      <ol className="flex flex-col gap-3" aria-live="polite" aria-relevant="additions text">
        {all.map((m, i) => (
          <li key={i} className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-[15px] leading-relaxed whitespace-pre-wrap ${m.role === "user" ? "self-end bg-amber-400/15 text-zinc-50" : "self-start bg-zinc-500/10 text-zinc-200"}`}>
            <span className="sr-only">{m.role === "user" ? t("Та: ", "You: ") : t("Ярилцагч: ", "Interviewer: ")}</span>
            {m.text || (busy && i === all.length - 1 ? <Typing label={t("Бичиж байна…", "Typing…")} /> : null)}
          </li>
        ))}
      </ol>
      <div ref={end} />
      {notice && <p role="alert" className="text-sm text-amber-300">{notice}</p>}
      {closed ? (
        <p className="rounded-2xl bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300" role="status">
          {t("Баярлалаа! Таны арга барилыг хадгаллаа. Хамгийн олон хүний хэрэглэдэг аргыг туршиж системд нэмнэ.", "Thank you! Your method is saved. We'll test the methods most members use and add them to the system.")}
        </p>
      ) : (
        <form onSubmit={send} className="flex items-end gap-2">
          <label htmlFor="method-msg" className="sr-only">{t("Таны хариулт", "Your answer")}</label>
          <textarea id="method-msg" className="input min-h-11 flex-1 resize-none" rows={2} maxLength={MAX_CHARS} value={draft} disabled={busy}
            placeholder={t("Хариултаа бичнэ үү…", "Type your answer…")} onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }} />
          <button className="btn shrink-0" disabled={busy || !draft.trim()}>{t("Илгээх", "Send")}</button>
        </form>
      )}
      <p className="text-xs text-zinc-500">{t("Энэ бол судалгаа: санхүүгийн зөвлөгөө биш. Дансны дугаар, нууц үг зэрэг хувийн мэдээлэл бүү бичээрэй.", "This is research, not financial advice. Please don't share account numbers, passwords or other personal details.")}</p>
    </section>
  );
}

function Typing({ label }: { label: string }) {
  return (
    <span role="status" aria-label={label} className="inline-flex gap-1 py-1">
      {[0, 1, 2].map((d) => <span key={d} aria-hidden className="h-1.5 w-1.5 animate-pulse rounded-full bg-zinc-400 motion-reduce:animate-none" style={{ animationDelay: `${d * 150}ms` }} />)}
    </span>
  );
}
