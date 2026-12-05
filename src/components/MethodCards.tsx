"use client";
import { startTransition, useActionState, useState } from "react";
import { saveMethodsAction, type MethodsState } from "@/lib/actions/methods";
import type { MethodCard } from "@/lib/methods";
import { useT } from "./PrefsProvider";


/**
 * One card per method with the robot's on/off switch. A change saves at once; the last method on cannot be switched
 * off, and a stopped or reserve one cannot be switched on.
 */
export function MethodCards({ cards, on }: { cards: MethodCard[]; on: string[] }) {
  const t = useT();
  const [state, action, pending] = useActionState<MethodsState, FormData>(saveMethodsAction, {});
  const [mine, setMine] = useState(() => new Set(on));
  // Saved from the new set itself (not the form), so a switch that is disabled still counts.
  const flip = (id: string, checked: boolean) => {
    const next = new Set(mine);
    if (checked) next.add(id); else next.delete(id);
    setMine(next);
    const fd = new FormData();
    for (const m of next) fd.append("method", m);
    startTransition(() => action(fd));
  };
  return (
    <form action={action} className="space-y-4">
      <div className="grid items-start gap-4 sm:gap-5 lg:grid-cols-2">
        {cards.map((c) => {
          const checked = mine.has(c.id);
          const last = checked && mine.size === 1;
          return (
            <section key={c.id} className="card space-y-3" aria-labelledby={`m-${c.id}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <span className="rounded-md bg-zinc-500/15 px-1.5 py-0.5 text-xs font-semibold text-zinc-300">{c.badge}</span>
                  <h2 id={`m-${c.id}`} className="card-title mt-2">{c.name}</h2>
                </div>
                <label className="flex min-h-11 shrink-0 cursor-pointer items-center gap-2 text-sm text-zinc-200">
                  <input type="checkbox" name="method" value={c.id} checked={checked} disabled={pending || last || (c.retired && !checked)}
                    onChange={(e) => flip(c.id, e.target.checked)} className="h-5 w-5 accent-amber-500" aria-describedby={last ? `last-${c.id}` : undefined} />
                  {checked ? t("Робот: асаалттай", "Robot: on") : t("Робот: унтраалттай", "Robot: off")}
                </label>
              </div>
              <p className="text-sm text-zinc-300">{c.entry}</p>
              <p className="text-sm text-zinc-400">🕒 {c.hours}</p>
              <dl className="space-y-1 text-sm">
                <div><dt className="inline text-zinc-500">{t("Backtest: ", "Backtest: ")}</dt><dd className="inline text-zinc-200 tabular-nums">{c.backtest}</dd></div>
                <div><dd className="text-xs text-zinc-500 tabular-nums">{c.halves}</dd></div>
                <div><dt className="inline text-zinc-500">{t("Амьд: ", "Live: ")}</dt><dd className="inline text-zinc-200 tabular-nums">{c.live}</dd></div>
                <div><dt className="inline text-zinc-500">{t("Хэрэглэж буй: ", "Using it: ")}</dt><dd className="inline text-zinc-200 tabular-nums">{c.members}</dd></div>
              </dl>
              {last && <p id={`last-${c.id}`} className="text-xs text-zinc-500">{t("Дор хаяж нэг арга асаалттай байх ёстой.", "At least one method stays on.")}</p>}
            </section>
          );
        })}
      </div>
      {state.error && <p role="alert" className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-400">{state.error}</p>}
      {state.ok && <p role="status" className="text-sm text-emerald-400">{state.ok}</p>}
      <noscript><button className="btn">{t("Хадгалах", "Save")}</button></noscript>
    </form>
  );
}
