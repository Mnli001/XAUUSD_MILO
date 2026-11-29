"use client";
import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { useT } from "./PrefsProvider";
import type { OnboardingStep } from "@/lib/onboarding";

const KEY = "xau_onboarding_hidden";
const noSubscribe = () => () => {};
const hiddenHere = () => { try { return localStorage.getItem(KEY) === "1"; } catch { return false; } };

/** The first three steps on Today, ticked off as they are done; gone once all are done or the member hides it. */
export function Onboarding({ steps }: { steps: OnboardingStep[] }) {
  const t = useT();
  const hidden = useSyncExternalStore(noSubscribe, hiddenHere, () => false);
  const [closed, setClosed] = useState(false);
  const left = steps.filter((s) => !s.done).length;
  if (hidden || closed || left === 0) return null;
  const hide = () => { try { localStorage.setItem(KEY, "1"); } catch { /* shown again next visit */ } setClosed(true); };
  const text: Record<OnboardingStep["id"], { title: string; body: string; cta: string }> = {
    demo: { title: t("Demo данс нээж нэг арилжаа хийх", "Open a demo account and make one trade"), body: t("Жинхэнэ мөнгөгүйгээр live үнээр BUY, SELL хийж, stop, target тавьж үзнэ.", "Buy or sell on the live price with play money, and try a stop and a target."), cta: t("Demo trade нээх", "Open Demo trade") },
    plan: { title: t("Багц сонгох", "Choose a plan"), body: t("Telegram дохио, MT5 робот, demo дээрх бот бүгд нээгдэнэ. QPay, банкны аппаар төлмөгц шууд.", "Telegram signals, the MT5 robot and the demo bot all open, the moment you pay by QPay or a bank app."), cta: t("Багцууд", "See plans") },
    bot: { title: t("Ботыг demo данс дээр ажиллуулж харах", "Watch the bot trade your demo account"), body: t("Бот дохио бүрийг таны demo данс дээр өөрөө нээж, хааж, үр дүнг тань харуулна. Жинхэнэ данс руу шилжихээсээ өмнө туршаад үзээрэй.", "The bot opens and closes each signal on your demo account by itself and shows you how it went. Try it before moving to a real account."), cta: t("Ботыг асаах", "Turn the bot on") },
  };
  return (
    <section className="card" aria-labelledby="onboarding-h">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 id="onboarding-h" className="card-title">{t("Эхлэх 3 алхам", "Three steps to start")}</h2>
          <p className="mt-1 text-sm text-zinc-400">{t(`${3 - left}/3 хийгдсэн`, `${3 - left} of 3 done`)}</p>
        </div>
        <button type="button" onClick={hide} className="text-sm text-zinc-500 hover:text-zinc-300">{t("Нуух", "Hide")}</button>
      </div>
      <ol className="mt-4 space-y-3">
        {steps.map((s, i) => {
          const x = text[s.id];
          const next = !s.done && !s.locked && steps.slice(0, i).every((p) => p.done || p.locked);
          return (
            <li key={s.id} className="flex items-start gap-3">
              <span aria-hidden className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-bold ${s.done ? "bg-emerald-500/20 text-emerald-300" : "bg-zinc-500/15 text-zinc-300"}`}>{s.done ? "✓" : i + 1}</span>
              <div className="min-w-0 flex-1">
                <p className={`text-sm font-semibold ${s.done ? "text-zinc-500 line-through" : "text-zinc-100"}`}>{x.title}<span className="sr-only">{s.done ? t(" (хийгдсэн)", " (done)") : ""}</span></p>
                {!s.done && <p className="mt-0.5 text-sm leading-relaxed text-zinc-400">{x.body}</p>}
                {!s.done && (s.locked
                  ? <p className="mt-1 text-xs text-zinc-500">{t("Багцтай болсны дараа нээгдэнэ.", "Opens with a plan.")}</p>
                  : <Link href={s.href} className={next ? "btn mt-2" : "btn-ghost mt-2"}>{x.cta}</Link>)}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
