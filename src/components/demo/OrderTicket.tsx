"use client";
import { useEffect, useState } from "react";
import { CONTRACT, marginFor, pnl, riskLots, type OrderType, type Side } from "@/lib/demo/engine";
import type { DemoView } from "@/lib/demo/view";
import { TermHint } from "../TermHint";
import { useViewer } from "../PrefsProvider";
import { demoAction, errorText, num, px } from "./common";
import { signedUsd, usd } from "@/lib/format";

type Price = { bid: number; ask: number } | null;
const SL_STEPS = [3, 5, 10];
const RR_STEPS = [1, 2, 3];
const RISK_STEPS = [0.5, 1, 2];
const round2 = (n: number) => Math.round(n * 100) / 100;

/** A switch as XM draws it: a pill with a knob. */
function Switch({ on, onChange, label, id }: { on: boolean; onChange: (b: boolean) => void; label: string; id?: string }) {
  return (
    <button type="button" role="switch" id={id} aria-checked={on} aria-label={label} onClick={() => onChange(!on)}
      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${on ? "bg-emerald-500" : "bg-zinc-700"}`}>
      <span aria-hidden className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "left-[22px]" : "left-0.5"}`} />
    </button>
  );
}

/**
 * The order panel, laid out as XM's: One Click Order, SELL and BUY with the spread between them, the amount in lots or
 * ounces, the margin it needs, an order at a price ("Buy when price is") and the stop and target. What the trade
 * risks is worked out before it is sent, and for a beginner a trade with warnings waits for a second press.
 */
export function OrderTicket({ view, price, now, nextHigh, picked, plan = null, onDone, oneClick = false, setOneClick, bare = false, preset = null }: {
  view: DemoView; price: Price; now: number; nextHigh: number | null; picked: { price: number; n: number } | null;
  /** A long/short plan drawn on the chart: its side, entry, stop and target fill the form. */
  plan?: { side: Side; entry: number; sl: number; tp: number; n: number } | null;
  onDone: (view: DemoView, message: string) => void;
  /** SELL and BUY open a market trade at once, with the amount, stop and target set here. */
  oneClick?: boolean;
  setOneClick?: (b: boolean) => void;
  /** No card around it: a sheet on a phone frames it. */
  bare?: boolean;
  /** A side picked outside the panel (the bar under the chart on a phone). */
  preset?: { side: Side; n: number } | null;
}) {
  const { t } = useViewer();
  const beginner = view.account.beginner;
  const [side, setSide] = useState<Side>("BUY");
  const [pendingOn, setPendingOn] = useState(false);
  const [at, setAt] = useState("");
  const [lots, setLots] = useState("0.01");
  const [unit, setUnit] = useState<"lots" | "oz">("lots");
  const [exitsOn, setExitsOn] = useState(true);
  const [sl, setSl] = useState("");
  const [tp, setTp] = useState("");
  const [note, setNote] = useState("");
  const [more, setMore] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [asking, setAsking] = useState(false); // "turn One Click Order on?"
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const market = (s: Side) => (price ? (s === "BUY" ? price.ask : price.bid) : null);
  const autoType = (s: Side, p: number | null): OrderType => {
    const m = market(s);
    if (p === null || m === null) return "LIMIT";
    return s === "BUY" ? (p < m ? "LIMIT" : "STOP") : (p > m ? "LIMIT" : "STOP");
  };

  // A click on the chart: its price becomes the order's price, as a limit or a stop by where it is.
  useEffect(() => {
    if (!picked || !price) return;
    /* eslint-disable react-hooks/set-state-in-effect -- a click on the chart sets the form */
    setAt(picked.price.toFixed(2));
    setPendingOn(true);
    setConfirm(false);
    /* eslint-enable react-hooks/set-state-in-effect */
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a new click, not every tick
  }, [picked]);

  useEffect(() => {
    if (!preset) return;
    /* eslint-disable react-hooks/set-state-in-effect -- the bar under the chart picks the side */
    if (preset.side !== side) { setSl(""); setTp(""); }
    setSide(preset.side);
    /* eslint-enable react-hooks/set-state-in-effect */
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a new pick
  }, [preset]);

  // A plan drawn on the chart: at the market if its entry is where the price is now, otherwise a limit or a stop.
  useEffect(() => {
    if (!plan || !price) return;
    const m = plan.side === "BUY" ? price.ask : price.bid;
    /* eslint-disable react-hooks/set-state-in-effect -- the plan fills the form */
    setSide(plan.side);
    setExitsOn(true);
    setSl(plan.sl.toFixed(2));
    setTp(plan.tp.toFixed(2));
    if (Math.abs(plan.entry - m) <= 0.5) setPendingOn(false);
    else { setAt(plan.entry.toFixed(2)); setPendingOn(true); }
    setConfirm(false);
    /* eslint-enable react-hooks/set-state-in-effect */
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a new plan, not every tick
  }, [plan]);

  const type: OrderType = pendingOn ? autoType(side, num(at)) : "MARKET";
  const entry = type === "MARKET" ? market(side) : num(at);
  const nLots = num(lots) ?? 0;
  const nSl = exitsOn ? num(sl) : null, nTp = exitsOn ? num(tp) : null;
  const lev = view.account.leverage;
  const equity = view.state.equity;
  const margin = entry ? marginFor(nLots, entry, lev) : 0;
  const share = view.state.free > 0 ? Math.min(100, (margin / view.state.free) * 100) : 100;
  const risk = entry && nSl !== null ? -pnl(side, nLots, entry, nSl) : null;
  const reward = entry && nTp !== null ? pnl(side, nLots, entry, nTp) : null;
  const riskPct = risk !== null && equity > 0 ? (risk / equity) * 100 : null;
  const rr = risk !== null && reward !== null && risk > 0 && reward > 0 ? reward / risk : null;
  const perDollar = round2(nLots * CONTRACT);
  const levelAfter = view.state.margin + margin > 0 ? (equity / (view.state.margin + margin)) * 100 : null;

  const warnings: string[] = [];
  if (risk !== null && risk <= 0) warnings.push(t(`SL буруу талд байна: ${side}-д үнээс ${side === "BUY" ? "доор" : "дээр"} тавина.`, `The stop is on the wrong side: for a ${side} it goes ${side === "BUY" ? "below" : "above"} the price.`));
  if (reward !== null && reward <= 0) warnings.push(t(`TP буруу талд байна: ${side}-д үнээс ${side === "BUY" ? "дээр" : "доор"} тавина.`, `The target is on the wrong side: for a ${side} it goes ${side === "BUY" ? "above" : "below"} the price.`));
  if (nSl === null) warnings.push(t("SL тавиагүй байна. SL-гүй арилжаа бол данс шатаах хамгийн түгээмэл шалтгаан.", "No stop loss. Trading without one is the most common way accounts blow up."));
  if (riskPct !== null && riskPct > 2.005) warnings.push(t(`Энэ арилжаа дансны ${riskPct.toFixed(1)}%-ийг эрсдэлд оруулж байна. Ихэнх trader нэг арилжаанд 1–2%-аас илүү эрсдэл гаргадаггүй.`, `This trade risks ${riskPct.toFixed(1)}% of the account. Most traders risk 1–2% at most per trade.`));
  if (rr !== null && rr < 1) warnings.push(t(`R:R 1:${rr.toFixed(2)} — хожвол алдахаасаа бага олно.`, `R:R 1:${rr.toFixed(2)}: a win pays less than a loss costs.`));
  if (levelAfter !== null && levelAfter < 200) warnings.push(t(`Нээсний дараа margin level ${levelAfter.toFixed(0)}% болно. 100%-д margin call, 50%-д stop-out.`, `After this the margin level is ${levelAfter.toFixed(0)}%. Margin call at 100%, stop-out at 50%.`));
  if (nextHigh !== null && now > 0 && nextHigh - now < 30 * 60_000 && nextHigh > now) warnings.push(t("30 минутын дотор чухал мэдээ гарна. Мэдээний үеэр үнэ хэдэн долларын дүүлэлт хийж, SL-ийг алгасч болно.", "A key release is less than 30 minutes away. Around news the price can jump several dollars and skip past a stop."));

  const setSlDist = (d: number) => { if (entry) setSl((side === "BUY" ? entry - d : entry + d).toFixed(2)); };
  const setRr = (k: number) => { if (entry && nSl !== null) setTp((side === "BUY" ? entry + k * Math.abs(entry - nSl) : entry - k * Math.abs(entry - nSl)).toFixed(2)); };
  const setRisk = (pct: number) => { if (entry && nSl !== null) { const l = riskLots(equity, pct, entry, nSl); if (l > 0) setLots(l.toFixed(2)); } };
  const step = (d: number) => setLots(Math.max(0.01, round2((num(lots) ?? 0) + d)).toFixed(2));

  async function send(s: Side = side, t0: OrderType = type) {
    setBusy(true);
    setError(null);
    const r = await demoAction({ action: "order", account: view.account.id, side: s, type: t0, lots: nLots, price: t0 === "MARKET" ? null : num(at), sl: nSl, tp: nTp, note: note.trim() || null });
    setBusy(false);
    setConfirm(false);
    if (r.error || !r.view) return setError(errorText(r.error, t));
    setNote("");
    onDone(r.view, t0 === "MARKET"
      ? t(`${s} ${nLots.toFixed(2)} lot нээгдлээ`, `${s} ${nLots.toFixed(2)} lots opened`)
      : t(`${s} ${t0 === "LIMIT" ? "Limit" : "Stop"} ${px(num(at) ?? 0)}-д тавигдлаа`, `${s} ${t0 === "LIMIT" ? "Limit" : "Stop"} placed at ${px(num(at) ?? 0)}`));
  }
  function place() {
    if (beginner && warnings.length && !confirm) return setConfirm(true);
    void send();
  }
  function pickSide(s: Side) {
    if (oneClick) { if (s !== side) { setSl(""); setTp(""); } setSide(s); void send(s, "MARKET"); return; }
    if (s !== side) { setSl(""); setTp(""); }
    setSide(s);
    setConfirm(false);
  }

  const spread = price ? round2(price.ask - price.bid) : null;
  const sideBtn = (s: Side) => {
    const on = side === s, buy = s === "BUY", p = market(s);
    const tone = buy ? "bg-emerald-500 text-white" : "bg-red-500 text-white";
    return (
      <button type="button" onClick={() => pickSide(s)} aria-pressed={on} disabled={oneClick && (busy || !price || !(nLots > 0))}
        className={`flex min-h-14 flex-1 flex-col justify-center rounded-lg px-3 transition-colors ${buy ? "items-end text-right" : "items-start text-left"} ${on ? tone : "bg-zinc-800/80 text-zinc-200 hover:bg-zinc-700"}`}>
        <span className={`text-[11px] font-bold tracking-wide ${on ? "text-white/85" : buy ? "text-emerald-400" : "text-red-400"}`}>{buy ? "BUY" : "SELL"}</span>
        <span className="text-base font-semibold tabular-nums">{p !== null ? px(p) : "—"}</span>
      </button>
    );
  };
  const typeLabel = (k: OrderType) => (k === "MARKET" ? "Market" : k === "LIMIT" ? "Limit" : "Stop");
  const small = "min-h-8 rounded-md border border-zinc-700 px-2.5 text-xs font-semibold text-zinc-300 hover:border-zinc-500 disabled:opacity-40";
  const box = "rounded-xl border border-zinc-800 bg-zinc-950/60";
  const amount = unit === "lots" ? lots : String(Math.round(nLots * CONTRACT * 100) / 100);
  const setAmount = (v: string) => {
    if (unit === "lots") return setLots(v);
    const n = num(v);
    setLots(n === null ? v : round2(n / CONTRACT).toFixed(2));
  };
  const placeName = `${side} ${nLots.toFixed(2)} ${type === "MARKET" ? (entry ? `@ ${px(entry)}` : "") : `${typeLabel(type)} @ ${num(at) !== null ? px(num(at)!) : "…"}`}`.trim();

  return (
    <section className={`${bare ? "" : "card"} space-y-3`} aria-labelledby="ticket-h">
      <h2 id="ticket-h" className="sr-only">{t("Захиалга", "New order")} · XAUUSD</h2>
      <div className="flex items-center justify-between gap-3">
        <label htmlFor="one-click" className="text-sm font-semibold text-zinc-100">One Click Order</label>
        <Switch id="one-click" on={oneClick} label="One Click Order" onChange={(b) => { if (!setOneClick) return; if (b) setAsking(true); else setOneClick(false); }} />
      </div>
      {asking && (
        <div role="alertdialog" aria-label="One Click Order" className="space-y-2 rounded-xl border border-amber-400/40 bg-amber-400/5 p-3 text-xs leading-relaxed text-amber-100">
          <p>{t("One Click Order асаавал SELL эсвэл BUY дармагц арилжаа шууд нээгдэнэ, дахин асуухгүй. Lot, SL, TP нь энд тохируулсан хэвээрээ явна.", "With One Click Order on, pressing SELL or BUY opens the trade at once, with no second question. It uses the lots, stop and target set here.")}</p>
          <div className="flex gap-2">
            <button type="button" className="min-h-9 flex-1 rounded-lg bg-amber-400 text-sm font-bold text-zinc-950" onClick={() => { setOneClick?.(true); setAsking(false); }}>{t("Асаах", "Turn on")}</button>
            <button type="button" className="min-h-9 flex-1 rounded-lg border border-zinc-700 text-sm text-zinc-200" onClick={() => setAsking(false)}>{t("Болих", "Cancel")}</button>
          </div>
        </div>
      )}

      <div className={`${box} relative flex gap-1.5 p-1.5`}>
        {sideBtn("SELL")}
        {sideBtn("BUY")}
        {spread !== null && <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-md border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-zinc-200" title="Spread">{spread.toFixed(2)}</span>}
      </div>
      {oneClick && <p className="text-xs text-amber-300">{t("One Click асаалттай: SELL/BUY дармагц шууд нээгдэнэ.", "One Click is on: SELL or BUY opens the trade at once.")}</p>}

      <div role="group" aria-label={t("Хэмжээ", "Amount in")} className="grid grid-cols-2 rounded-lg bg-zinc-800/80 p-0.5 text-sm">
        {(["oz", "lots"] as const).map((u) => (
          <button key={u} type="button" aria-pressed={unit === u} onClick={() => setUnit(u)}
            className={`min-h-8 rounded-md ${unit === u ? "bg-zinc-950 font-semibold text-zinc-50" : "text-zinc-400 hover:text-zinc-100"}`}>{u === "oz" ? "Quantity" : "Lots"}</button>
        ))}
      </div>
      <div className={`${box} flex items-center gap-2 px-3 py-2`}>
        <div className="min-w-0 flex-1">
          <label htmlFor="t-lots" className="block text-[11px] text-zinc-500">{unit === "lots" ? "Lot(s)" : "oz"} {unit === "lots" && <TermHint id="lot" />}</label>
          <input id="t-lots" aria-label={unit === "lots" ? "Lot(s)" : "oz (ounces)"} className="w-full bg-transparent text-lg font-semibold text-zinc-50 tabular-nums outline-none" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </div>
        <button type="button" className={`${small} h-9 w-9 px-0 text-base`} onClick={() => step(-0.01)} aria-label={t("Lot багасгах", "Fewer lots")}>−</button>
        <button type="button" className={`${small} h-9 w-9 px-0 text-base`} onClick={() => step(0.01)} aria-label={t("Lot нэмэх", "More lots")}>+</button>
      </div>
      <div className="space-y-1">
        <div className="flex justify-between text-xs text-zinc-400"><span>Required margin <span className="font-semibold text-zinc-200 tabular-nums">{usd(margin)}</span></span><span className="font-semibold tabular-nums text-zinc-200">{share.toFixed(2)}%</span></div>
        <div className="h-1.5 overflow-hidden rounded-full bg-zinc-800"><div className={`h-full rounded-full ${share > 80 ? "bg-red-500" : share > 40 ? "bg-amber-400" : "bg-sky-500"}`} style={{ width: `${share}%` }} /></div>
        <p className="text-[11px] text-zinc-500 tabular-nums">{t(`Үнэ $1 хөдлөхөд ±$${perDollar}`, `$1 move = ±$${perDollar}`)}</p>
      </div>

      <div className={`${box} space-y-2 px-3 py-2.5`}>
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm font-medium text-zinc-200">{side === "BUY" ? "Buy" : "Sell"} when price is</span>
          <Switch on={pendingOn} label={`${side === "BUY" ? "Buy" : "Sell"} when price is`} onChange={(b) => { setPendingOn(b); if (b && !at && entry) setAt(entry.toFixed(2)); setConfirm(false); }} />
        </div>
        {pendingOn && (
          <div>
            <label htmlFor="t-price" className="sr-only">{t(`${side} ${typeLabel(type)} үнэ`, `${side} ${typeLabel(type)} price`)}</label>
            <input id="t-price" aria-label={t(`${side} ${typeLabel(type)} үнэ`, `${side} ${typeLabel(type)} price`)} className="input tabular-nums" inputMode="decimal" value={at} onChange={(e) => setAt(e.target.value)} placeholder={market(side) !== null ? px(market(side)!) : ""} />
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-500">
              <b className="text-zinc-300">{side} {typeLabel(type)}</b>{" · "}
              {type === "LIMIT"
                ? t(side === "BUY" ? "үнэ доош бууж ирээд энэ үнэд хүрэхэд худалдаж авна." : "үнэ дээш гарч ирээд энэ үнэд хүрэхэд зарна.", side === "BUY" ? "buys when the price comes down to this level." : "sells when the price comes up to this level.")
                : t(side === "BUY" ? "үнэ энэ түвшнийг дээш эвдэхэд худалдаж авна." : "үнэ энэ түвшнийг доош эвдэхэд зарна.", side === "BUY" ? "buys when the price breaks up through this level." : "sells when the price breaks down through this level.")}
              {" "}{t("Чарт дээр дарж үнээ сонгож болно.", "You can click the chart to pick the price.")}
            </p>
          </div>
        )}
      </div>

      <div className={`${box} space-y-2.5 px-3 py-2.5`}>
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm font-medium text-zinc-200">TP/SL</span>
          <Switch on={exitsOn} label="TP/SL" onChange={(b) => { setExitsOn(b); setConfirm(false); }} />
        </div>
        {exitsOn && <>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="t-tp" className="text-[11px] text-emerald-400">Take profit <TermHint id="take-profit" /></label>
              <input id="t-tp" aria-label="Take profit" className="input tabular-nums" inputMode="decimal" value={tp} onChange={(e) => setTp(e.target.value)} placeholder={t("үнэ", "price")} />
            </div>
            <div>
              <label htmlFor="t-sl" className="text-[11px] text-red-400">Stop loss <TermHint id="stop-loss" /></label>
              <input id="t-sl" aria-label="Stop loss" className="input tabular-nums" inputMode="decimal" value={sl} onChange={(e) => setSl(e.target.value)} placeholder={t("үнэ", "price")} />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1">
            <span className="mr-1 text-[11px] text-zinc-500">SL</span>
            {SL_STEPS.map((d) => <button key={d} type="button" className={small} disabled={!entry} onClick={() => setSlDist(d)}>${d}</button>)}
            <span className="ml-2 mr-1 text-[11px] text-zinc-500">TP</span>
            {RR_STEPS.map((k) => <button key={k} type="button" className={small} disabled={!entry || nSl === null} onClick={() => setRr(k)}>1:{k}</button>)}
          </div>
          <div className="flex flex-wrap items-center gap-1">
            <span className="mr-1 text-[11px] text-zinc-500">{t("Эрсдэлээр lot", "Size by risk")}</span>
            {RISK_STEPS.map((p) => <button key={p} type="button" className={small} disabled={!entry || nSl === null} onClick={() => setRisk(p)}>{p}%</button>)}
          </div>
          <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs tabular-nums">
            <dt className="text-zinc-500">{t("SL-д хүрвэл", "At the stop")}</dt>
            <dd className="text-right text-red-400">{risk !== null && risk > 0 ? `${signedUsd(-risk)} (${riskPct!.toFixed(2)}%)` : "—"}</dd>
            <dt className="text-zinc-500">{t("TP-д хүрвэл", "At the target")}</dt>
            <dd className="text-right text-emerald-400">{reward !== null && reward > 0 ? signedUsd(reward) : "—"}</dd>
            <dt className="text-zinc-500">R:R <TermHint id="rr" /></dt>
            <dd className="text-right text-zinc-200">{rr !== null ? `1:${rr.toFixed(2)}` : "—"}</dd>
          </dl>
        </>}
      </div>

      <button type="button" className="text-xs font-medium text-zinc-400 underline-offset-2 hover:text-zinc-200 hover:underline" aria-expanded={more} onClick={() => setMore(!more)}>
        {more ? t("Тэмдэглэлийг нуух", "Hide the note") : t("+ Яагаад орж байгаагаа тэмдэглэх", "+ Note why you are taking it")}
      </button>
      {more && (
        <textarea aria-label={t("Яагаад энэ арилжааг хийж байна вэ?", "Why are you taking this trade?")} className="input min-h-16" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)}
          placeholder={t("Жишээ: 1H trend дээшээ, EMA 50 дээр буцаж ирсэн, SL сүүлийн low-ийн доор", "e.g. 1H trend up, pulled back to EMA 50, stop under the last low")} />
      )}

      {beginner && warnings.length > 0 && (
        <ul className="space-y-1.5 rounded-xl border border-amber-400/30 bg-amber-400/5 p-3 text-xs leading-relaxed text-amber-100" aria-label={t("Анхааруулга", "Warnings")}>
          {warnings.map((w) => <li key={w} className="flex gap-2"><span aria-hidden>⚠</span><span>{w}</span></li>)}
        </ul>
      )}
      {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
      {!price && <p className="text-sm text-zinc-400">{t("Live үнэ ирэхгүй байгаа тул арилжаа түр хаалттай.", "Trading is paused while the live price is not coming in.")}</p>}

      <button type="button" onClick={place} disabled={busy || !price || !(nLots > 0) || (type !== "MARKET" && !num(at))} aria-label={confirm ? t("Анхааруулгыг ойлгосон, нээх", "I understand, place it") : placeName}
        className={`flex min-h-14 w-full items-center justify-between rounded-xl px-4 text-left text-white transition-colors disabled:opacity-40 ${side === "BUY" ? "bg-emerald-500 hover:bg-emerald-400" : "bg-red-500 hover:bg-red-400"}`}>
        <span>
          <span className="block text-xs font-medium text-white/85">{busy ? t("Илгээж байна…", "Sending…") : confirm ? t("Анхааруулгыг ойлгосон", "I understand the warnings") : `Place ${side === "BUY" ? "Buy" : "Sell"} ${typeLabel(type)} · ${nLots.toFixed(2)} lot`}</span>
          <span className="block text-lg font-bold tabular-nums">{confirm ? t("Нээх", "Place it") : entry ? `${type === "MARKET" ? "Place Order at" : "@"} ${px(entry)}` : "…"}</span>
        </span>
        <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M7 17 17 7M9 7h8v8" /></svg>
      </button>
      {confirm && <button type="button" className="btn-ghost w-full" onClick={() => setConfirm(false)}>{t("Буцаад засах", "Go back and change it")}</button>}
    </section>
  );
}
