"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import type { Levels } from "@/lib/snapshot";
import { accountState, closePriceFor, pnl } from "@/lib/demo/engine";
import type { DemoView } from "@/lib/demo/view";
import { journalStats, type JRow } from "@/lib/journalStats";
import { useQuote } from "@/lib/liveClient";
import { CandleChart } from "../CandleChart";
import type { TradeOverlay } from "../chart/TradeLines";
import type { Plan } from "../chart/DrawingLayer";
import { JournalSummary } from "../JournalView";
import { LiveBadge } from "../LiveQuote";
import { useViewer } from "../PrefsProvider";
import { usePoll } from "../usePoll";
import { FullscreenExit, useFullscreen } from "../useFullscreen";
import { demoAction, errorText, px, reasonText } from "./common";
import { signedUsd, toneOf, usd } from "@/lib/format";
import { DemoAccountTab } from "./DemoAccountTab";
import { DemoGuide, DemoMissions } from "./DemoLearn";
import { DemoBot } from "./DemoBot";
import { YouVsBot } from "./YouVsBot";
import { accountNo } from "@/lib/demo/view";
import { DemoOpenForm } from "./DemoOpenForm";
import { HistoryTable, PendingTable, PositionsTable } from "./DemoTables";
import { OrderTicket } from "./OrderTicket";

type Tab = "positions" | "pending" | "history" | "stats" | "account";
export type DemoContext = { bias: { label: string; buyerPct: number } | null; next: { title: string; at: number } | null };

/** The demo trading terminal: account figures, the live chart, the order ticket, and the trades. */
export function DemoTerminal({ accounts, initial, levels, context, paid }: { accounts: { id: string; name: string; number: number }[]; initial: string; levels: Levels | null; context: DemoContext; paid: boolean }) {
  const v = useViewer();
  const { t } = v;
  const router = useRouter();
  const [accountId, setAccountId] = useState(initial);
  const [view, setView] = useState<DemoView | null>(null);
  const [tab, setTab] = useState<Tab>("positions");
  const [who, setWho] = useState<"ALL" | "MANUAL" | "BOT">("ALL"); // whose closed trades the history and stats show
  const [opening, setOpening] = useState(false);
  const [picked, setPicked] = useState<{ price: number; n: number } | null>(null);
  const [plan, setPlan] = useState<{ side: "BUY" | "SELL"; entry: number; sl: number; tp: number; n: number } | null>(null);
  const [toasts, setToasts] = useState<{ id: number; text: string; tone: number }[]>([]);
  const [oneClick, setOneClickState] = useState(false);
  const [sheet, setSheet] = useState(false); // the order panel as a sheet, on a phone
  const [preset, setPreset] = useState<{ side: "BUY" | "SELL"; n: number } | null>(null);
  const [mounted, setMounted] = useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- the phone bar is drawn on the body, which exists only after mount
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read once after mount: storage is not there during server render
    try { setOneClickState(localStorage.getItem("xau.demo.oneclick") === "1"); } catch { /* storage unavailable */ }
  }, []);
  const setOneClick = useCallback((b: boolean) => { setOneClickState(b); try { localStorage.setItem("xau.demo.oneclick", b ? "1" : "0"); } catch { /* storage unavailable */ } }, []);
  const seen = useRef<Set<string> | null>(null);
  const quote = useQuote();
  const { ref: fsRef, full, toggle: fsToggle, boxClass: fsBox } = useFullscreen<HTMLDivElement>(); // the whole terminal: chart, ticket and trades
  const fs = useMemo(() => ({ full, toggle: fsToggle }), [full, fsToggle]);

  const toast = useCallback((text: string, tn = 0) => {
    const id = Date.now() + Math.random();
    setToasts((x) => [...x.slice(-2), { id, text, tone: tn }]);
    window.setTimeout(() => setToasts((x) => x.filter((y) => y.id !== id)), 5000);
  }, []);

  // A trade the price closed (stop, target, stop-out) or a pending order that filled between two looks is announced.
  const take = useCallback((next: DemoView, announce: boolean) => {
    const ids = new Set(next.history.map((h) => h.id));
    if (announce && seen.current) {
      for (const h of next.history) {
        if (!seen.current.has(h.id) && h.closeReason !== "MANUAL") toast(`${reasonText(h.closeReason, t)}: ${h.side} ${h.lots.toFixed(2)} ${signedUsd(h.profit ?? 0)}`, h.profit ?? 0);
      }
    }
    seen.current = ids;
    setView(next);
  }, [t, toast]);

  const load = useCallback(async () => {
    const r = await fetch(`/api/demo/state?account=${encodeURIComponent(accountId)}`, { cache: "no-store" });
    if (r.ok) take((await r.json()) as DemoView, true);
  }, [accountId, take]);
  useEffect(() => { seen.current = null; }, [accountId]);
  usePoll(load, 2000);

  const onDone = useCallback((next: DemoView, message: string) => { take(next, false); toast(message); }, [take, toast]);

  const price = quote?.live && quote.bid && quote.ask ? { bid: quote.bid, ask: quote.ask } : view?.price ?? null;
  const st = view ? accountState(view.account.balance, view.account.leverage, view.positions.map((p) => ({ side: p.side, lots: p.lots, openPrice: p.openPrice! })), price) : null;

  const bot = useMemo(() => view ? {
    trades: view.history.slice(0, 300).map((h) => ({ ticket: h.id, side: h.side, lots: h.lots, openPrice: h.openPrice!, closePrice: h.closePrice!, profit: h.profit ?? 0, openedAt: h.openedAt ? new Date(h.openedAt).toISOString() : null, closedAt: new Date(h.closedAt!).toISOString() })),
    open: view.positions.map((p) => ({ ticket: p.id, side: p.side, lots: p.lots, openPrice: p.openPrice!, sl: p.sl ?? 0, tp: p.tp ?? 0, profit: price ? pnl(p.side, p.lots, p.openPrice!, closePriceFor(p.side, price)) : 0 })),
  } : null, [view, price?.bid, price?.ask]); // eslint-disable-line react-hooks/exhaustive-deps -- the price's two numbers, not its object
  const act = useCallback(async (payload: Record<string, unknown>, ok: string) => {
    const r = await demoAction({ account: accountId, ...payload });
    if (r.error || !r.view) return toast(errorText(r.error, t), -1);
    take(r.view, false);
    toast(ok);
  }, [accountId, t, take, toast]);
  const trade: TradeOverlay | undefined = view ? {
    positions: view.positions.map((p) => ({ id: p.id, side: p.side, lots: p.lots, openPrice: p.openPrice!, sl: p.sl, tp: p.tp, profit: price ? pnl(p.side, p.lots, p.openPrice!, closePriceFor(p.side, price)) : 0 })),
    pending: view.pending.filter((o) => o.type !== "MARKET").map((o) => ({ id: o.id, side: o.side, type: o.type as "LIMIT" | "STOP", price: o.price!, lots: o.lots, sl: o.sl, tp: o.tp })),
    onClose: (id) => void act({ action: "close", id }, t("Арилжаа хаагдлаа", "Trade closed")),
    onCancel: (id) => void act({ action: "cancel", id }, t("Захиалга цуцлагдлаа", "Order cancelled")),
    onModify: (id, next) => void act({ action: "modify", id, sl: next.sl, tp: next.tp, price: next.price }, t(`Өөрчлөгдлөө${next.sl !== null ? ` · SL ${px(next.sl)}` : ""}${next.tp !== null ? ` · TP ${px(next.tp)}` : ""}`, `Updated${next.sl !== null ? ` · SL ${px(next.sl)}` : ""}${next.tp !== null ? ` · TP ${px(next.tp)}` : ""}`)),
  } : undefined;
  const shown = useMemo(() => (view?.history ?? []).filter((h) => who === "ALL" || h.source === who), [view, who]);
  const hasBot = (view?.history ?? []).some((h) => h.source === "BOT") || (view?.positions ?? []).some((h) => h.source === "BOT");
  const rows: JRow[] = useMemo(() => shown.map((h) => ({ symbol: "XAUUSD", side: h.side, lots: h.lots, openPrice: h.openPrice!, closePrice: h.closePrice!, openTime: new Date(h.openedAt ?? h.closedAt!), closeTime: new Date(h.closedAt!), profit: h.profit ?? 0, magic: h.source === "BOT" ? "bot" : "0" })), [shown]);
  const onPick = useCallback((p: number) => setPicked((x) => ({ price: p, n: (x?.n ?? 0) + 1 })), []);
  const onPlan = useCallback((p: Plan) => { setPlan((x) => ({ ...p, n: (x?.n ?? 0) + 1 })); toast(t("Төлөвлөгөө захиалгын хэсэгт орлоо. Lot-оо шалгаад илгээнэ үү.", "The plan is in the order ticket. Check the lots and send it.")); }, [t, toast]);

  if (opening) return <DemoOpenForm count={accounts.length} onCancel={() => setOpening(false)} onOpened={(id) => { setOpening(false); router.push(`/demo?a=${id}`); router.refresh(); setAccountId(id); }} />;
  if (!view || !st) return <div className="card text-sm text-zinc-500">{t("Ачаалж байна…", "Loading…")}</div>;

  const a = view.account;
  const tabBtn = (k: Tab, label: string) => (
    <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
      className={`min-h-11 shrink-0 border-b-2 px-3 text-sm ${tab === k ? "border-sky-400 font-semibold text-zinc-50" : "border-transparent text-zinc-400 hover:text-zinc-200"}`}>{label}</button>
  );
  const gain = st.equity - a.startBalance;
  const openPnl = st.floating;
  const spread = price ? Math.round((price.ask - price.bid) * 100) / 100 : null;
  // The account's figures along the bottom, as XM shows them.
  const figs: [string, string, string][] = [
    [t("Баланс", "Balance"), usd(st.balance), "text-zinc-100"],
    ["Equity", usd(st.equity), "text-zinc-100"],
    ["Free margin", usd(st.free), st.free < 0 ? "text-red-400" : "text-zinc-100"],
    ["Margin", usd(st.margin), "text-zinc-100"],
    ["Margin level", st.level === null ? "—" : `${st.level.toFixed(2)}%`, st.level !== null && st.level < 100 ? "text-red-400" : "text-zinc-100"],
  ];
  const ticket = (bare: boolean) => (
    <OrderTicket view={{ ...view, state: st }} price={price} now={quote?.at ?? view.price?.at ?? 0} nextHigh={context.next?.at ?? null} picked={picked} plan={plan}
      onDone={(v2, m) => { onDone(v2, m); setSheet(false); }} oneClick={oneClick} setOneClick={setOneClick} bare={bare} preset={preset} />
  );
  const quick = async (side: "BUY" | "SELL") => {
    if (!oneClick) { setPreset((p) => ({ side, n: (p?.n ?? 0) + 1 })); setSheet(true); return; }
    await act({ action: "order", side, type: "MARKET", lots: 0.01, price: null, sl: null, tp: null }, t(`${side} 0.01 lot нээгдлээ`, `${side} 0.01 lots opened`));
  };

  return (
    <div ref={fsRef} className={`space-y-3 sm:space-y-4 ${fsBox}`}>
      <FullscreenExit fs={fs} />

      {/* The account, as XM's top bar shows it: which demo account, its equity and the running profit. */}
      <section className={`card flex-wrap items-center gap-x-3 gap-y-2 py-2.5 ${full ? "hidden lg:flex" : "flex"}`} aria-label={t("Данс", "Account")}>
        <label className="sr-only" htmlFor="demo-acct">{t("Demo данс", "Demo account")}</label>
        <div className="flex items-center gap-2 whitespace-nowrap rounded-xl border border-zinc-700 bg-zinc-950/60 px-2 py-1.5">
          <span className="rounded-md bg-amber-400/15 px-1.5 py-0.5 text-[11px] font-bold text-amber-300">Demo</span>
          <span className="text-base font-bold tabular-nums text-zinc-50">{usd(st.equity)}</span>
          <span className={`text-sm font-semibold tabular-nums ${toneOf(openPnl)}`}>{signedUsd(openPnl)}</span>
        </div>
        <div className="min-w-0">
          <select id="demo-acct" className="max-w-48 cursor-pointer rounded-lg border border-zinc-800 bg-zinc-950/60 px-2 py-1.5 text-xs text-zinc-300 outline-none hover:text-zinc-100" value={accountId}
            onChange={(e) => { if (e.target.value === "+") return setOpening(true); setAccountId(e.target.value); router.replace(`/demo?a=${e.target.value}`); }}>
            {accounts.map((x) => <option key={x.id} value={x.id}>{x.name} · {accountNo(x.number)}</option>)}
            {accounts.length < 3 && <option value="+">{t("+ Шинэ данс нээх", "+ Open a new account")}</option>}
          </select>
        </div>
        <span className="text-xs text-zinc-500 tabular-nums">{accountNo(a.number)} · 1:{a.leverage}</span>
        {a.bot.on && <span className="rounded-md bg-emerald-500/15 px-2 py-1 text-xs font-bold text-emerald-300">{t("Bot ажиллаж байна", "Bot running")}</span>}
        <LiveBadge />
        <span className={`ml-auto text-xs tabular-nums ${toneOf(gain)}`}>{t("Эхэлснээс хойш", "Since the start")} {signedUsd(gain)} ({((gain / a.startBalance) * 100).toFixed(2)}%)</span>
      </section>
      {st.level !== null && st.level < 100 && <p role="alert" className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-300">{t("Margin call: margin level 100%-иас доош орлоо. 50% хүрвэл хамгийн их алдагдалтай арилжаа автоматаар хаагдана.", "Margin call: the margin level is under 100%. At 50% the worst trade is closed for you.")}</p>}
      {!price && <p className="rounded-lg bg-zinc-800/80 px-3 py-2 text-sm text-zinc-300">{t("Зах зээл хаалттай эсвэл live үнэ ирэхгүй байна, тиймээс арилжаа түр зогссон. Нээлттэй арилжаа, SL/TP болон захиалга үнэ ирэхэд үргэлжилнэ.", "The market is closed or the live price is not coming in, so trading is paused. Open trades, stops, targets and orders carry on when the price is back.")}</p>}

      <div className="grid gap-3 sm:gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-3 sm:space-y-4">
          <section className="card overflow-hidden px-0 py-0 sm:px-0" aria-label="XAUUSD">
            {/* The instrument, as XM heads its chart: the symbol, the price, and the open trades with their running total. */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-zinc-800 px-3 py-2">
              <span aria-hidden className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-amber-300 to-amber-600 text-[11px] font-black text-zinc-950">Au</span>
              <div className="min-w-0">
                <p className="text-sm font-bold leading-tight text-zinc-50">GOLD <span className="font-medium text-zinc-500">XAUUSD</span></p>
                <p className="text-xs leading-tight text-zinc-500">Gold vs US Dollar</p>
              </div>
              <p className="text-lg font-bold tabular-nums text-zinc-50">{price ? px(price.bid) : "—"}</p>
              {spread !== null && <span className="rounded-md bg-zinc-800 px-1.5 py-0.5 text-[11px] tabular-nums text-zinc-400">spread {spread.toFixed(2)}</span>}
              {view.positions.length > 0 && (
                <button type="button" onClick={() => setTab("positions")} className="flex items-center gap-1.5 rounded-full bg-zinc-800 py-1 pl-1 pr-2.5 text-xs font-semibold tabular-nums">
                  <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-sky-500 px-1 text-[11px] text-white">{view.positions.length}</span>
                  <span className={toneOf(openPnl)}>{signedUsd(openPnl)}</span>
                </button>
              )}
            </div>
            <CandleChart bare levels={levels} bot={bot} owner="demo" trade={trade} onPickPrice={onPick} onPlan={onPlan} fs={fs}
              height={fs.full ? "h-[calc(100dvh-400px)] min-h-[280px] lg:h-[calc(100dvh-260px)]" : "h-[58dvh] max-h-[640px] min-h-[340px] lg:h-[62dvh]"} />
            <dl className="flex gap-x-5 overflow-x-auto border-t border-zinc-800 px-3 py-2 text-xs [scrollbar-width:none]">
              {figs.map(([k, v2, cls]) => <div key={k} className="flex shrink-0 gap-1.5"><dt className="text-zinc-500">{k}:</dt><dd className={`font-semibold tabular-nums ${cls}`}>{v2}</dd></div>)}
            </dl>
          </section>
          {(context.next || context.bias) && (
            <section className={`card flex-wrap gap-x-6 gap-y-2 text-sm ${full ? "hidden lg:flex" : "flex"}`} aria-label={t("Зах зээлийн нөхцөл", "Market context")}>
              {context.bias && <p className="text-zinc-300">{t("Site-ын үнэлгээ", "The site's reading")}: <b className="text-zinc-100">{context.bias.label}</b> <span className="text-zinc-500 tabular-nums">· {t("авагч", "buyers")} {context.bias.buyerPct}%</span></p>}
              {context.next && <p className="text-zinc-300">{t("Дараагийн чухал мэдээ", "Next key release")}: <b className="text-zinc-100">{context.next.title}</b> <span className="text-zinc-500 tabular-nums">· {v.dateTime(new Date(context.next.at))}</span></p>}
            </section>
          )}
        </div>
        <div className={`space-y-3 sm:space-y-4 ${full ? "hidden lg:block" : ""}`}>
          <div className="hidden lg:block">{ticket(false)}</div>
          <DemoBot view={view} price={price} paid={paid} canOpenAnother={accounts.length < 3} onDone={onDone}
            onOpenedForBot={(id) => { router.push(`/demo?a=${id}`); router.refresh(); }} />
          {a.beginner && <DemoMissions missions={view.missions} />}
        </div>
      </div>

      <section className={`card px-0 pb-2 pt-0 sm:px-0 ${full ? "hidden lg:block" : ""}`}>
        <div role="tablist" aria-label={t("Арилжаа", "Trades")} className="flex overflow-x-auto border-b border-zinc-800 px-2">
          {tabBtn("positions", t(`Нээлттэй (${view.positions.length})`, `Open (${view.positions.length})`))}
          {tabBtn("pending", t(`Захиалга (${view.pending.length})`, `Orders (${view.pending.length})`))}
          {tabBtn("history", t("Түүх", "History"))}
          {tabBtn("stats", t("Статистик", "Stats"))}
          {tabBtn("account", t("Данс", "Account"))}
        </div>
        <div role="tabpanel">
          {tab === "positions" && <PositionsTable view={view} price={price} onDone={onDone} />}
          {tab === "pending" && <PendingTable view={view} price={price} onDone={onDone} />}
          {(tab === "history" || tab === "stats") && (hasBot ? <div role="group" aria-label={t("Хэний арилжаа", "Whose trades")} className="flex gap-2 px-4 pt-3">
            {(["ALL", "MANUAL", "BOT"] as const).map((k) => <button key={k} type="button" aria-pressed={who === k} onClick={() => setWho(k)}
              className={`min-h-9 rounded-full border px-3.5 text-sm font-semibold ${who === k ? "border-amber-400 bg-amber-400/10 text-amber-100" : "border-zinc-700 text-zinc-400 hover:text-zinc-200"}`}>
              {k === "ALL" ? t("Бүгд", "All") : k === "MANUAL" ? t("Гараар", "By hand") : "Bot"}</button>)}
          </div> : null)}
          {tab === "history" && <HistoryTable view={{ ...view, history: shown }} />}
          {tab === "stats" && hasBot && <YouVsBot history={view.history} />}
          {tab === "stats" && (rows.length >= 3
            ? <div className="space-y-4 p-4"><JournalSummary rows={rows} s={journalStats(rows, v)} v={v} /></div>
            : <p className="px-4 py-6 text-sm text-zinc-500">{t("Статистик 3 болон түүнээс дээш хаасан арилжаанаас эхэлж гарна. Хэдий чинээ олон арилжаа хийнэ, төдий чинээ бодит дүгнэлт гарна.", "Stats start from 3 closed trades. The more trades, the more the figures mean.")}</p>)}
          {tab === "account" && <DemoAccountTab view={view} onDone={onDone} onDeleted={() => { router.push("/demo"); router.refresh(); }} />}
        </div>
      </section>

      {!full && <DemoGuide />}

      {/* On a phone: SELL and BUY stay under the thumb above the tab bar; either opens the order panel as a sheet. */}
      <div aria-hidden className="h-20 lg:hidden" />
      {mounted && createPortal(<>
      <div aria-live="polite" className="pointer-events-none fixed right-4 top-20 z-[95] flex w-72 flex-col gap-2">
        {toasts.map((x) => <p key={x.id} className={`pointer-events-auto rounded-xl border bg-zinc-900 px-4 py-3 text-sm shadow-lg ${x.tone > 0 ? "border-emerald-500/50 text-emerald-200" : x.tone < 0 ? "border-red-500/50 text-red-200" : "border-zinc-700 text-zinc-100"}`}>{x.text}</p>)}
      </div>
      <div className={`fixed inset-x-2.5 ${full ? "bottom-[calc(env(safe-area-inset-bottom)+0.5rem)]" : "bottom-[calc(env(safe-area-inset-bottom)+5rem)]"} z-[75] mx-auto flex max-w-xl gap-1.5 rounded-2xl border border-zinc-700 bg-zinc-900/95 p-1.5 shadow-2xl backdrop-blur lg:hidden`} role="group" aria-label={t("Хурдан захиалга", "Quick order")}>
        {(["SELL", "BUY"] as const).map((s) => (
          <button key={s} type="button" onClick={() => void quick(s)} disabled={!price}
            className={`flex min-h-12 flex-1 flex-col justify-center rounded-xl px-3 text-white disabled:opacity-40 ${s === "BUY" ? "order-3 items-end bg-emerald-500" : "order-1 items-start bg-red-500"}`}>
            <span className="text-[11px] font-bold text-white/85">{s}{oneClick ? " · 1-click" : ""}</span>
            <span className="text-base font-bold tabular-nums">{price ? px(s === "BUY" ? price.ask : price.bid) : "—"}</span>
          </button>
        ))}
        <span className="order-2 flex w-12 flex-col items-center justify-center text-[10px] text-zinc-500"><span>spread</span><b className="text-xs tabular-nums text-zinc-200">{spread?.toFixed(2) ?? "—"}</b></span>
      </div>
      {sheet && (
        <div className="fixed inset-0 z-[85] flex items-end bg-black/50 lg:hidden" onClick={(e) => { if (e.target === e.currentTarget) setSheet(false); }}>
          <div role="dialog" aria-modal="true" aria-label={t("Захиалга", "New order")} className="max-h-[88dvh] w-full overflow-y-auto rounded-t-3xl border-t border-zinc-700 bg-zinc-900 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-2">
            <div className="mb-2 flex items-center justify-between">
              <span aria-hidden className="mx-auto h-1 w-10 rounded-full bg-zinc-700" />
            </div>
            <div className="mb-2 flex items-center justify-between"><p className="text-base font-bold text-zinc-50">GOLD · XAUUSD</p>
              <button type="button" onClick={() => setSheet(false)} className="flex h-9 w-9 items-center justify-center rounded-full text-zinc-400 hover:bg-zinc-800" aria-label={t("Хаах", "Close")}>✕</button></div>
            {ticket(true)}
          </div>
        </div>
      )}
      </>, document.fullscreenElement ?? document.body)}
    </div>
  );
}
