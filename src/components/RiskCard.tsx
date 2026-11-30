"use client";
import { useActionState, useState } from "react";
import { useT } from "./PrefsProvider";
import { saveRiskAction, type RiskState } from "@/lib/actions/risk";
import { usd } from "@/lib/format";
import type { RiskInput, Template } from "@/lib/risk";

type Bar = { used: number; limit: number; pct: number };
export type RiskView = {
  login: string;
  rule: RiskInput | null;
  reading: { daily: Bar; max: Bar; target: { made: number; goal: number; pct: number; left: number } | null } | null;
  breach: "RISK_DAILY" | "RISK_MAX" | null;
  /** Limits are set but the robot's last report came from a file older than PROP_ROBOT_VERSION (the sync stops it as OLD_ROBOT). */
  oldRobot?: boolean;
};

function Meter({ label, bar, tone, sign = "−" }: { label: string; bar: Bar; tone: string; sign?: string }) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 text-sm"><span className="text-zinc-300">{label}</span><span className="tabular-nums text-zinc-100">{sign}{usd(Math.abs(bar.used))} <span className="text-zinc-500">/ {usd(bar.limit)}</span></span></div>
      <div className="mt-1.5 h-2 rounded-full bg-zinc-800" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, bar.pct)}><div className={`h-2 rounded-full ${tone}`} style={{ width: `${Math.min(100, bar.pct)}%` }} /></div>
    </div>
  );
}

type Vals = Record<"daily" | "dailyUnit" | "dailyPctOf" | "dailyBase" | "max" | "maxUnit" | "target" | "targetUnit" | "blockAt" | "closeAt" | "resetHour" | "resetZone", string> & { countOpen: boolean; template: string };
const valsOf = (r: Omit<RiskInput, "accountSize" | "closeOnBreach" | "template">, template: string): Vals => ({
  daily: String(r.dailyLoss), dailyUnit: r.dailyUnit, dailyPctOf: r.dailyPctOf, dailyBase: r.dailyBase, max: String(r.maxLoss), maxUnit: r.maxUnit,
  target: r.profitTarget == null ? "" : String(r.profitTarget), targetUnit: r.targetUnit, blockAt: String(r.blockAt), closeAt: String(r.closeAt),
  resetHour: String(r.resetHour), resetZone: r.resetZone, countOpen: r.countOpen, template,
});

/** Prop firm mode on the Robot page: the challenge's limits and, once the robot reports, how much of each is used. */
export function RiskCard({ view, templates }: { view: RiskView; templates: Template[] }) {
  const t = useT();
  const [state, action, pending] = useActionState<RiskState, FormData>(saveRiskAction, {});
  const r = view.rule;
  const [v, setV] = useState<Vals>(() => valsOf(r ?? templates[0], r ? (r.template ?? "") : templates[0].id));
  const set = (k: keyof Vals) => (e: { target: { value: string } }) => setV({ ...v, [k]: e.target.value });
  const tpl = templates.find((x) => x.id === v.template);
  const block = Number(r?.blockAt ?? 85), close = Number(r?.closeAt ?? 95);
  const tone = (pct: number) => (pct >= close ? "bg-red-400" : pct >= block ? "bg-orange-400" : pct >= 70 ? "bg-amber-400" : "bg-emerald-400/80");
  const unit = (name: keyof Vals, label: string) => (
    <select aria-label={label} name={name} className="input w-20 shrink-0" value={v[name] as string} onChange={set(name)}><option value="PCT">%</option><option value="USD">$</option></select>
  );
  return (
    <section id="risk" className="card scroll-mt-24" aria-labelledby="riskmgr-h">
      <h2 id="riskmgr-h" className="card-title">{t("Prop firm горим", "Prop firm mode")}</h2>
      <p className="mt-1 max-w-prose text-sm leading-relaxed text-zinc-400">{t("Challenge-ийнхаа өдрийн болон нийт алдагдлын хязгаарыг тавина. Робот хязгаарыг өөрөө мөрдөнө: аюулгүйн түвшинд шинэ арилжаа нээхгүй, хаах түвшинд бүгдийг хааж зогсоно. Сайт ч тайлан бүрээр давхар шалгана.", "Set your challenge's daily and overall loss limits. The robot enforces them itself: at the safety level it opens nothing new, at the close level it closes everything and stops. The site checks every report as well.")}</p>
      {view.oldRobot && <p role="status" className="mt-3 rounded-lg bg-amber-500/10 px-3 py-2 text-sm text-amber-200">{t("Prop firm горимд шинэ робот хэрэгтэй: дээрээс шинэ XauBot.ex5 татаж солиод Start дарна уу.", "Prop firm mode needs the new robot: download the new XauBot.ex5 above, replace it and press Start.")}</p>}
      {view.breach && <p role="alert" className="mt-3 rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-200">{view.breach === "RISK_DAILY" ? t("Өдрийн хязгаарт хүрсэн: робот дараагийн өдөр хүртэл зогсоно.", "The daily limit was reached: the robot stays off until the next day.") : t("Нийт хязгаарт хүрсэн: дүрмээ шинэчилтэл робот асахгүй.", "The overall limit was reached: the robot stays off until you update the rules.")}</p>}
      {view.reading && (
        <div className="mt-4 space-y-3">
          <Meter label={t(`Өдрийн хязгаар: ${view.reading.daily.pct}% ашиглагдсан`, `Daily limit: ${view.reading.daily.pct}% used`)} bar={view.reading.daily} tone={tone(view.reading.daily.pct)} />
          <Meter label={t(`Нийт хязгаар: ${view.reading.max.pct}%`, `Overall limit: ${view.reading.max.pct}%`)} bar={view.reading.max} tone={tone(view.reading.max.pct)} />
          {view.reading.target && (
            <Meter label={view.reading.target.left > 0 ? t(`Ашгийн зорилт хүртэл ${usd(view.reading.target.left)}`, `${usd(view.reading.target.left)} to the profit target`) : t("Ашгийн зорилтод хүрсэн", "Profit target reached")}
              bar={{ used: view.reading.target.made, limit: view.reading.target.goal, pct: view.reading.target.pct }} tone="bg-emerald-400/80" sign={view.reading.target.made < 0 ? "−" : "+"} />
          )}
        </div>
      )}
      <form action={action} className="mt-5 space-y-3">
        <input type="hidden" name="login" value={view.login} />
        <input type="hidden" name="template" value={v.template} />
        <div className="flex flex-wrap gap-2" role="group" aria-label={t("Бэлэн загвар", "Templates")}>
          {templates.map((p) => (
            <button key={p.id} type="button" aria-pressed={v.template === p.id} className={`rounded-full border px-3 py-1 text-xs ${v.template === p.id ? "border-zinc-400 text-zinc-100" : "border-zinc-700 text-zinc-300 hover:border-zinc-500"}`} onClick={() => setV(valsOf(p, p.id))}>{p.name}</button>
          ))}
          <button type="button" aria-pressed={v.template === ""} className={`rounded-full border px-3 py-1 text-xs ${v.template === "" ? "border-zinc-400 text-zinc-100" : "border-zinc-700 text-zinc-300 hover:border-zinc-500"}`} onClick={() => setV({ ...v, template: "" })}>{t("Өөрийн", "Custom")}</button>
        </div>
        <p className="text-xs leading-relaxed text-zinc-500">
          {t("Фирмүүд дүрмээ өөрчилдөг: өөрийн фирмийн одоогийн дүрмийг шалгаад тоогоо засна уу.", "Firms change their rules: check your firm's current rules and adjust the numbers.")}
          {tpl && <> {t(`${tpl.checkedOn}-нд шалгасан`, `Checked on ${tpl.checkedOn}`)}{!tpl.verified && t(" (зарим утга баталгаажаагүй)", " (some values unverified)")} · <a className="underline" href={tpl.source} target="_blank" rel="noreferrer">{t("эх сурвалж", "source")}</a></>}
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div><label className="label" htmlFor="risk-size">{t("Эхний баланс ($)", "Initial balance ($)")}</label><input id="risk-size" name="accountSize" className="input tabular-nums" type="number" min="1" step="any" required defaultValue={r?.accountSize ?? ""} /></div>
          <div><label className="label" htmlFor="risk-target">{t("Ашгийн зорилт", "Profit target")}</label><div className="flex gap-2"><input id="risk-target" name="profitTarget" className="input tabular-nums" type="number" min="0.01" step="any" placeholder={t("заавал биш", "optional")} value={v.target} onChange={set("target")} />{unit("targetUnit", t("Зорилтын нэгж", "Target unit"))}</div></div>
          <div><label className="label" htmlFor="risk-daily">{t("Өдрийн хязгаар", "Daily limit")}</label><div className="flex gap-2"><input id="risk-daily" name="dailyLoss" className="input tabular-nums" type="number" min="0.01" step="any" required value={v.daily} onChange={set("daily")} />{unit("dailyUnit", t("Өдрийн хязгаарын нэгж", "Daily limit unit"))}</div></div>
          <div><label className="label" htmlFor="risk-max">{t("Нийт хязгаар (эхний балансаас)", "Overall limit (from the initial balance)")}</label><div className="flex gap-2"><input id="risk-max" name="maxLoss" className="input tabular-nums" type="number" min="0.01" step="any" required value={v.max} onChange={set("max")} />{unit("maxUnit", t("Нийт хязгаарын нэгж", "Overall limit unit"))}</div></div>
          <div><label className="label" htmlFor="risk-base">{t("Өдрийг юунаас хэмжих", "The day is measured from")}</label>
            <select id="risk-base" name="dailyBase" className="input" value={v.dailyBase} onChange={set("dailyBase")}>
              <option value="BALANCE">{t("өдрийн эхний баланс", "the day's starting balance")}</option>
              <option value="EQUITY">{t("өдрийн эхний equity", "the day's starting equity")}</option>
              <option value="HIGHER">{t("аль ихийг нь (баланс эсвэл equity)", "whichever is larger (balance or equity)")}</option>
            </select></div>
          <div><label className="label" htmlFor="risk-pctof">{t("Өдрийн %-ийг юунаас", "The daily % is of")}</label>
            <select id="risk-pctof" name="dailyPctOf" className="input" value={v.dailyPctOf} onChange={set("dailyPctOf")} disabled={v.dailyUnit === "USD"}>
              <option value="INITIAL">{t("эхний баланс", "the initial balance")}</option>
              <option value="DAY">{t("өдрийн эхлэл", "the day's start")}</option>
            </select>{v.dailyUnit === "USD" && <input type="hidden" name="dailyPctOf" value={v.dailyPctOf} />}</div>
          <div><label className="label" htmlFor="risk-reset">{t("Өдөр шинэчлэгдэх цаг", "The day resets at")}</label>
            <div className="flex gap-2">
              <select id="risk-reset" name="resetHour" className="input w-24 shrink-0 tabular-nums" value={v.resetHour} onChange={set("resetHour")}>{Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{String(h).padStart(2, "0")}:00</option>)}</select>
              <select aria-label={t("Цагийн бүс", "Clock")} name="resetZone" className="input" value={v.resetZone} onChange={set("resetZone")}>
                <option value="SERVER">{t("брокерын серверийн цаг", "broker server time")}</option>
                <option value="CET">CE(S)T</option>
                <option value="UTC">UTC</option>
              </select>
            </div></div>
          <div><span className="label">{t("Аюулгүйн зай (хязгаарын %)", "Safety buffer (% of a limit)")}</span>
            <div className="flex gap-2">
              <label className="flex-1 text-xs text-zinc-400">{t("Шинэ арилжаа зогсоох", "Stop new trades at")}<input name="blockAt" className="input tabular-nums" type="number" min="1" max="100" step="any" required value={v.blockAt} onChange={set("blockAt")} /></label>
              <label className="flex-1 text-xs text-zinc-400">{t("Бүгдийг хааж зогсох", "Close all and stop at")}<input name="closeAt" className="input tabular-nums" type="number" min="1" max="100" step="any" required value={v.closeAt} onChange={set("closeAt")} /></label>
            </div></div>
        </div>
        <label className="flex items-center gap-2 text-sm text-zinc-300"><input type="checkbox" name="countOpen" checked={v.countOpen} onChange={(e) => setV({ ...v, countOpen: e.target.checked })} />{t("Нээлттэй арилжааг тооцох (equity-ээр хэмжих)", "Include open trades (measure on equity)")}</label>
        <label className="flex items-center gap-2 text-sm text-zinc-300"><input type="checkbox" name="closeOnBreach" defaultChecked={r?.closeOnBreach ?? true} />{t("Хаах түвшинд роботын нээлттэй арилжааг хаах", "Close the robot's open trades at the close level")}</label>
        <div className="flex flex-wrap gap-3">
          <button className="btn" disabled={pending}>{t("Хадгалах", "Save")}</button>
          {r && <button className="btn-ghost text-red-300" name="remove" value="1" formNoValidate disabled={pending}>{t("Хязгаарыг арилгах", "Remove limits")}</button>}
        </div>
        {state.ok && <p role="status" className="text-sm text-emerald-400">{state.ok}</p>}
        {state.error && <p role="alert" className="text-sm text-red-300">{state.error}</p>}
      </form>
    </section>
  );
}
