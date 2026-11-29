"use client";
import Link from "next/link";
import { useState } from "react";
import { closePriceFor, pnl } from "@/lib/demo/engine";
import { BOT_DAILY_LOSS_PCT, BOT_DD_PCT, BOT_MAX_OPEN, BOT_RISK } from "@/lib/demo/botRules";
import type { DemoView } from "@/lib/demo/view";
import type { T } from "@/lib/i18n";
import type { Viewer } from "@/lib/viewer";
import { signedUsd, toneOf } from "@/lib/format";
import { useViewer } from "../PrefsProvider";
import { demoAction, errorText, num, px, ruleName } from "./common";

type Price = { bid: number; ask: number } | null;
const RISKS = [0.5, 1, 2];

/** The bot's last status code (lib/demo/botDb.ts) in words. */
export function botStatusText(code: string | null, v: Viewer): string {
  const { t } = v;
  const [kind, a, b, c, d] = (code ?? "WAIT").split(":");
  const hours = t(`Ази ${v.ub("15:00")}–${v.ub("20:00")}, Нью-Йорк ${v.ub("21:30")}–${v.ub("02:00")} (${v.zone})`, `Asia ${v.ub("15:00")}–${v.ub("20:00")}, New York ${v.ub("21:30")}–${v.ub("02:00")} (${v.zone})`);
  switch (kind) {
    case "ENTERED": return t(`${ruleName(b, t)}: ${a} орлоо.`, `${ruleName(b, t)}: ${a} entered.`);
    case "STOPPED": return t("Зогссон. Нээлттэй арилжаа нь SL, TP, хаах цагтайгаа үргэлжилнэ.", "Stopped. Its open trades carry on with their stop, target and closing time.");
    case "LOSS_DAY": return t(`Өдрийн алдагдлын хязгаар (${BOT_DAILY_LOSS_PCT}%) хүрсэн: bot-ын арилжааг хаасан, маргааш ${v.ub("08:00")} хүртэл шинээр орохгүй.`, `Daily loss limit (${BOT_DAILY_LOSS_PCT}%) reached: the bot's trades were closed, no new entries until ${v.ub("08:00")} tomorrow.`);
    case "LOSS_DD": return t(`Оргилоосоо ${BOT_DD_PCT}% уналтад хүрсэн тул bot зогссон. Дахин эхлүүлбэл оргил шинээр тоологдоно.`, `It fell ${BOT_DD_PCT}% from its peak, so the bot stopped. Starting it again counts the peak afresh.`);
    case "NO_ACCESS": return t("Багцын хугацаа дууссан тул bot зогссон.", "The plan ended, so the bot stopped.");
    case "SKIP": {
      const why = {
        old: t("дохио 30 минутаас хуучин", "the signal is over 30 minutes old"),
        pastStop: t("үнэ stop-ийг давчихсан", "the price is already past the stop"),
        ran: t(`үнэ орох түвшнээс ${d ?? ""}R явчихсан (0.3R-аас их)`, `the price already ran ${d ?? ""}R past the entry (over 0.3R)`),
        close: t("stop эсвэл target хэт ойр", "the stop or target is too close"),
        exitPassed: t("дүрмийн хаах цаг өнгөрсөн", "the rule's closing time has passed"),
        full: t(`bot-ын ${BOT_MAX_OPEN} арилжаа нээлттэй байна`, `the bot already holds ${BOT_MAX_OPEN} trades`),
        small: t("данс жижиг: 0.01 lot ч дансны 5%-иас их эрсдэлтэй", "the account is too small: even 0.01 lot risks over 5% of it"),
        margin: t("free margin хүрэлцэхгүй", "not enough free margin"),
        taken: t("энэ дохиогоор орсон", "this signal was taken"),
      }[a as "old"] ?? a;
      return t(`${ruleName(c, t)} ${b}: орсонгүй, ${why}.`, `${ruleName(c, t)} ${b}: not taken, ${why}.`);
    }
    default: return t(`Дараагийн Setup дохиог хүлээж байна (${hours}).`, `Waiting for the next Setup signal (${hours}).`);
  }
}

function botRules(t: T): string {
  return t(
    `Сайтын Setup дохиогоор (Азийн болон Нью-Йоркийн breakout) MT5 robot-той яг ижил дүрмээр арилжаа хийнэ: setup-ийн SL, TP, дүрмийн хаах цаг; дохио 30 минутаас хуучин эсвэл үнэ 0.3R-аас их явсан бол орохгүй; нэг зэрэг ${BOT_MAX_OPEN} хүртэл; ижил чиглэлд хоёр дахь нь хагас хэмжээтэй; өдөрт ${BOT_DAILY_LOSS_PCT}%, оргилоос ${BOT_DD_PCT}% алдвал зогсоно. Таны өөрийн арилжаанд хүрэхгүй.`,
    `It trades the site's Setup signals (the Asian and New York breakouts) by the MT5 robot's own rules: the setup's stop, target and closing time; no entry once a signal is 30 minutes old or the price has run over 0.3R; up to ${BOT_MAX_OPEN} at once; a second trade the same way at half size; it stops at ${BOT_DAILY_LOSS_PCT}% lost in a day or ${BOT_DD_PCT}% down from its peak. Your own trades are left alone.`);
}

/** Starting and stopping the web bot on this demo account, and what it is doing. */
export function DemoBot({ view, price, paid, canOpenAnother, onDone, onOpenedForBot }: {
  view: DemoView; price: Price; paid: boolean; canOpenAnother: boolean;
  onDone: (v: DemoView, m: string) => void; onOpenedForBot: (accountId: string) => void;
}) {
  const v = useViewer();
  const { t } = v;
  const bot = view.account.bot;
  const [risk, setRisk] = useState(String(bot.riskPct));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mine = [...view.positions, ...view.history].some((o) => o.source === "MANUAL");
  const open = view.positions.filter((o) => o.source === "BOT");
  const floating = price ? open.reduce((s, o) => s + pnl(o.side, o.lots, o.openPrice!, closePriceFor(o.side, price)), 0) : 0;
  const closed = view.history.filter((o) => o.source === "BOT");
  const net = closed.reduce((s, o) => s + (o.profit ?? 0), 0) + floating;

  async function run(payload: Record<string, unknown>, ok: string) {
    setBusy(true);
    setError(null);
    const r = await demoAction({ account: view.account.id, ...payload });
    setBusy(false);
    if (r.error || !r.view) return setError(errorText(r.error, t));
    onDone(r.view, ok);
  }
  async function separate() {
    const pct = num(risk) ?? 1;
    setBusy(true);
    setError(null);
    const made = await demoAction({ action: "open", name: "Bot demo", balance: view.account.startBalance, leverage: view.account.leverage, beginner: false });
    if (made.error || !made.account) { setBusy(false); return setError(errorText(made.error, t)); }
    const started = await demoAction({ action: "botStart", account: made.account.id, riskPct: pct });
    setBusy(false);
    if (started.error) setError(errorText(started.error, t));
    onOpenedForBot(made.account.id);
  }

  const chip = (on: boolean) => `min-h-9 rounded-lg border px-3 text-sm font-semibold tabular-nums ${on ? "border-amber-400 bg-amber-400/10 text-amber-100" : "border-zinc-700 text-zinc-300 hover:border-zinc-500"}`;
  return (
    <section className="card space-y-3.5" aria-labelledby="bot-h">
      <div className="flex items-center justify-between gap-2">
        <h2 id="bot-h" className="text-base font-semibold text-zinc-50">Bot</h2>
        <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${bot.on ? "bg-emerald-500/15 text-emerald-300" : "bg-zinc-800 text-zinc-400"}`}>
          {bot.on ? t("Ажиллаж байна", "Running") : t("Зогссон", "Stopped")}
        </span>
      </div>
      <p className="text-xs leading-relaxed text-zinc-400">{botRules(t)}</p>

      {!paid ? (
        <div className="rounded-xl border border-amber-400/30 bg-amber-400/5 p-3 text-sm text-amber-100">
          <p>{t("Demo дансан дээр bot ажиллуулах нь багцтай гишүүнд нээлттэй. Багц авмагц энд нэг товчоор эхлүүлнэ.", "Running the bot on a demo account comes with a plan. With one, it starts here with one press.")}</p>
          <Link href="/plans" className="btn mt-3">{t("Багц үзэх", "See the plans")}</Link>
        </div>
      ) : (
        <>
          {(bot.on || bot.status) && <p className="glass-inset px-3 py-2.5 text-sm leading-relaxed text-zinc-200" aria-live="polite">{botStatusText(bot.guard ?? bot.status, v)}</p>}
          {(open.length > 0 || closed.length > 0) && (
            <p className="text-sm tabular-nums text-zinc-300">
              {t(`Bot: нээлттэй ${open.length}, хаасан ${closed.length} · нийт `, `Bot: ${open.length} open, ${closed.length} closed · net `)}
              <b className={toneOf(net)}>{signedUsd(net)}</b>
            </p>
          )}
          {!bot.on && (
            <fieldset>
              <legend className="label">{t("Арилжаа бүрийн эрсдэл (балансын %)", "Risk per trade (% of balance)")}</legend>
              <div className="flex flex-wrap gap-2">
                {RISKS.map((r) => <button key={r} type="button" className={chip(num(risk) === r)} aria-pressed={num(risk) === r} onClick={() => setRisk(String(r))}>{r}%</button>)}
                <input aria-label={t("Өөр хувь", "Other percent")} className="input w-24 tabular-nums" inputMode="decimal" value={risk} onChange={(e) => setRisk(e.target.value)} />
              </div>
              <p className="mt-1.5 text-xs text-zinc-500">{t(`MT5 robot-ын анхны тохиргоо 1%. Зөвшөөрөгдөх хүрээ ${BOT_RISK.min}–${BOT_RISK.max}%.`, `The MT5 robot starts at 1%. Allowed: ${BOT_RISK.min}–${BOT_RISK.max}%.`)}</p>
            </fieldset>
          )}
          {bot.on
            ? <button type="button" className="btn-ghost w-full" disabled={busy} onClick={() => run({ action: "botStop" }, t("Bot зогслоо", "The bot stopped"))}>{t("Bot-ыг зогсоох", "Stop the bot")}</button>
            : <button type="button" className="btn w-full" disabled={busy} onClick={() => run({ action: "botStart", riskPct: num(risk) ?? 0 }, t("Bot эхэллээ", "The bot started"))}>{t("Bot-ыг энэ дансанд эхлүүлэх", "Start the bot on this account")}</button>}
          {!bot.on && mine && canOpenAnother && (
            <div className="rounded-xl border border-zinc-700 p-3 text-sm text-zinc-300">
              <p>{t("Энэ дансанд таны өөрийн арилжаа бий. Та болон bot-ын үр дүнг цэвэр харьцуулахын тулд bot-ыг тусдаа дансанд ажиллуулаарай.", "This account has your own trades. To compare you and the bot cleanly, run the bot on an account of its own.")}</p>
              <button type="button" className="btn-ghost mt-2.5" disabled={busy} onClick={separate}>{t("Bot-д тусдаа данс нээж эхлүүлэх", "Open a separate account and start the bot")}</button>
            </div>
          )}
          {open.length > 0 && (
            <ul className="space-y-1 text-xs text-zinc-400 tabular-nums">
              {open.map((o) => <li key={o.id}>{ruleName(o.rule, t)} · {o.side} {o.lots.toFixed(2)} @ {px(o.openPrice!)}{o.exitAt ? t(` · хаах ${v.time(new Date(o.exitAt))}`, ` · closes ${v.time(new Date(o.exitAt))}`) : ""}</li>)}
            </ul>
          )}
          <p className="text-xs text-zinc-500">{t("Live үнэ ирэхгүй үед (амралтын өдөр эсвэл feed тасарвал) bot ч хүлээнэ. Ажиллахын тулд та сайт дээр байх шаардлагагүй.", "While the live price is not coming in (weekends, or the feed is down) the bot waits too. You do not need to keep the site open.")}</p>
        </>
      )}
      {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
    </section>
  );
}
