import Link from "next/link";
import type { T } from "@/lib/i18n";
import type { AdminContact } from "@/lib/contact";
import { PLANS, PLAN_IDS, applyPlan, tugrik, type PlanId } from "@/lib/plans";
import type { Tier } from "@/lib/tiers";
import { TierFeatureList, freeFeatures } from "./PlanFeatures";

/** A hidden number. The real value never reaches the page; a screen reader hears why it is hidden. */
export function Masked({ t, className = "" }: { t: T; className?: string }) {
  return (
    <span className={`font-mono tracking-[0.18em] text-zinc-500 select-none ${className}`}>
      <span aria-hidden>*****</span><span className="sr-only">{t("багцтай хэрэглэгчдэд нээгдэнэ", "opens with a plan")}</span>
    </span>
  );
}

/** A small link to the plans, under a locked card. */
export function UnlockLink({ t }: { t: T }) {
  return (
    <Link href="/plans" className="inline-flex min-h-9 items-center gap-1.5 rounded-xl text-sm font-semibold text-amber-300 hover:text-amber-200">
      <svg aria-hidden viewBox="0 0 20 20" className="h-4 w-4" fill="currentColor"><path fillRule="evenodd" d="M10 2a4 4 0 0 0-4 4v2H5a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6a2 2 0 0 0-2-2h-1V6a4 4 0 0 0-4-4Zm2 6V6a2 2 0 1 0-4 0v2h4Z" clipRule="evenodd" /></svg>
      {t("Багц сонгож нээх", "Choose a plan to open")}
    </Link>
  );
}

/** How people pay, in their words: QPay or a bank app (the checkout behind it is Wire's; see src/lib/wire.ts). */
export const payWays = (t: T) => t("QPay / банкны апп (мөн карт, Toki)", "QPay / a bank app (cards and Toki work too)");

const DAY = 864e5;
const perMonth = (id: PlanId, t: T) => t(`${tugrik(PLANS[id].amount)} / сар`, `${tugrik(PLANS[id].amount)} / month`);

/** What a page locked to `need` says: the tier that opens it and its price, and the member's own tier if lower. */
function stripText(t: T, need: Tier, tier: Tier | null) {
  const name = PLANS[need].name;
  const what = need === "SIGNAL"
    ? t(`Дохио, setup, бүх тоо ${name} багцаар нээгдэнэ`, `Signals, setups and every number open with the ${name} plan`)
    : need === "ROBOT"
      ? t(`MT5 робот ${name} багцаар нээгдэнэ`, `The MT5 robot opens with the ${name} plan`)
      : t(`Энэ хэсэг ${name} багцаар нээгдэнэ`, `This opens with the ${name} plan`);
  return { mine: tier ? t(`Таны багц: ${PLANS[tier].name}.`, `Your plan: ${PLANS[tier].name}.`) : null, what };
}

/**
 * The paywall as one slim strip: the tier that opens this page, its price, and the way to the Plans page. Every page
 * that locks something shows this once; only the Plans page shows the full card.
 */
export function PlansStrip({ t, need = "SIGNAL", tier = null, what: label }: { t: T; need?: Tier; tier?: Tier | null; what?: string }) {
  const { mine, what: said } = stripText(t, need, tier);
  const what = label ?? said;
  return (
    <aside className="flex flex-wrap items-center gap-x-4 gap-y-2.5 rounded-[20px] border px-4 py-3 sm:px-5" aria-label={t("Багц", "Plans")}
      style={{ borderColor: "var(--hairline-gold)", background: "linear-gradient(90deg, rgb(217 181 102 / 0.1), transparent 70%), var(--panel-bg)" }} data-testid="plans-strip">
      <svg aria-hidden viewBox="0 0 20 20" className="h-4 w-4 shrink-0 text-amber-400" fill="currentColor"><path fillRule="evenodd" d="M10 2a4 4 0 0 0-4 4v2H5a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6a2 2 0 0 0-2-2h-1V6a4 4 0 0 0-4-4Zm2 6V6a2 2 0 1 0-4 0v2h4Z" clipRule="evenodd" /></svg>
      <p className="min-w-0 flex-1 text-sm leading-snug text-zinc-200">
        {mine && <span className="text-zinc-400">{mine} </span>}
        {what}
        <span className="text-zinc-400 tabular-nums"> · {perMonth(need, t)}</span>
      </p>
      <Link href="/plans" className="btn min-h-9 px-4 text-sm whitespace-nowrap max-sm:w-full">{t("Багц сонгох", "Choose a plan")}</Link>
    </aside>
  );
}

/**
 * The three tiers side by side, each with what it adds and a form that posts its plan id. For a member, their own
 * tier says "renew" and every other tier says what their days left become there (converted by price, see applyPlan).
 * `payOn` is false until the Wire settings are entered: the plans still show, the buttons wait, and the admin's
 * contact is given instead. Anywhere but the Plans page (`variant="full"`) this is the slim strip.
 */
export function PlansCard({ t, choose, payOn, contact, current = null, need, tier = null, now = new Date(), fmt = (d) => d.toISOString().slice(0, 10), links = false, variant = "strip" }: {
  t: T; choose: (form: FormData) => Promise<void>; payOn: boolean; contact: AdminContact | null; compact?: boolean; variant?: "full" | "strip";
  current?: { tier: Tier; until: Date } | null; need?: Tier; tier?: Tier | null; now?: Date; fmt?: (d: Date) => string; links?: boolean;
}) {
  if (variant === "strip") return <PlansStrip t={t} need={need} tier={tier} />;
  const pick = need ?? current?.tier ?? "ROBOT";
  const left = current ? Math.max(0, current.until.getTime() - now.getTime()) : 0;
  return (
    <section className="card border-amber-400/25" aria-labelledby="plans-h">
      <h2 id="plans-h" className="card-title">{current ? t("Багцаа сунгах эсвэл солих", "Renew or change your plan") : t("Багц сонгох", "Choose a plan")}</h2>
      <p className="mt-1 max-w-prose text-sm leading-relaxed text-zinc-400">
        {current
          ? t(`Таны ${PLANS[current.tier].name} багц ${fmt(current.until)} хүртэл. Ижил багцаа сунгавал хоног дээр нь нэмэгдэнэ. Өөр багц руу шилжвэл үлдсэн хоног тань үнийн харьцаагаар шинэ багцын хоног болж хадгалагдана.`, `Your ${PLANS[current.tier].name} plan runs until ${fmt(current.until)}. Renewing it adds the days on top. Moving to another plan keeps the days left, turned into the new plan's days by price.`)
          : t("Бүгд сар бүрээр. Дээд багц доод багцынхаа бүх зүйлийг агуулна. Төлбөр баталгаажмагц шууд нээгдэнэ.", "All monthly. Each plan holds everything in the one below it. It opens the moment the payment is confirmed.")}
      </p>
      <ul className="mt-4 grid gap-3 lg:grid-cols-3">
        {PLAN_IDS.map((id, i) => {
          const p = PLANS[id];
          const mine = current?.tier === id;
          const after = applyPlan(current ?? { tier: null, until: null }, now, id, p.days);
          const kept = current && !mine && left > 0 ? Math.floor((after.until.getTime() - now.getTime() - p.days * DAY) / DAY) : null;
          return (
            <li key={id} className={`flex flex-col rounded-2xl border p-4 ${id === pick ? "border-amber-400/40 bg-amber-400/[0.06]" : ""}`} style={id === pick ? undefined : { borderColor: "var(--hairline)" }}>
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="font-display text-2xl text-zinc-50">{p.name}</h3>
                {mine && <span className="text-xs font-semibold text-emerald-400">{t("Таны багц", "Your plan")}</span>}
              </div>
              <p className="mt-2 text-2xl font-semibold text-amber-300 tabular-nums">{tugrik(p.amount)}</p>
              <p className="text-xs text-zinc-500">{t(`сард · ${p.days} хоног`, `a month · ${p.days} days`)}</p>
              {i > 0 && <p className="mt-3 text-xs font-semibold text-zinc-300">{t(`${PLANS[PLAN_IDS[i - 1]].name}-ийн бүх зүйл, дээр нь:`, `Everything in ${PLANS[PLAN_IDS[i - 1]].name}, plus:`)}</p>}
              <TierFeatureList t={t} tier={id} links={links} className={i > 0 ? "mt-2" : "mt-3"} />
              <div className="mt-auto pt-4">
                {current && (
                  <p className="mb-2 text-xs leading-relaxed text-zinc-400 tabular-nums">
                    {kept !== null && t(`Үлдсэн ${Math.ceil(left / DAY)} хоног тань ${kept} хоног болно. `, `Your ${Math.ceil(left / DAY)} days left become ${kept} days. `)}
                    {t(`${fmt(after.until)} хүртэл`, `Until ${fmt(after.until)}`)}
                  </p>
                )}
                <form action={choose}>
                  <input type="hidden" name="plan" value={id} />
                  <button className={`${id === pick ? "btn" : "btn-ghost"} w-full`} disabled={!payOn}>{mine ? t(`${p.name} сунгах`, `Renew ${p.name}`) : t(`${p.name} сонгох`, `Choose ${p.name}`)}</button>
                </form>
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-4 text-sm leading-relaxed text-zinc-400"><span className="font-semibold text-zinc-200">{t("Үнэгүй:", "Free:")}</span> {freeFeatures(t).join(", ")}.</p>
      {!payOn && (
        <div className="mt-4 rounded-2xl border border-zinc-700/60 p-4 text-sm text-zinc-300">
          <p>{t("Онлайн төлбөр удахгүй нээгдэнэ.", "Online payment opens soon.")}{contact ? ` ${t("Одоо авах бол админд хандаарай:", "To buy now, contact the admin:")}` : ""}</p>
          {contact && <p className="mt-1 font-semibold text-amber-200">{contact.url ? <a href={contact.url} target="_blank" rel="noopener noreferrer" className="underline decoration-amber-400/50 underline-offset-4">{contact.text}</a> : contact.text}</p>}
        </div>
      )}
      <p className="mt-3 text-xs leading-relaxed text-zinc-500">{t(`Төлбөр: ${payWays(t)}. Түүхэн статистикт суурилсан мэдээлэл, санхүүгийн зөвлөгөө биш.`, `Payment: ${payWays(t)}. Information based on historical statistics, not financial advice.`)}</p>
    </section>
  );
}
