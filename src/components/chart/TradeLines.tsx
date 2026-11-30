"use client";
import { useEffect, useRef, useState } from "react";
import { pnl } from "@/lib/demo/engine";
import { signedUsd } from "@/lib/format";
import { useViewer } from "../PrefsProvider";
import type { ChartHandle } from "./DrawingLayer";

type Side = "BUY" | "SELL";
export type TradeOverlay = {
  positions: { id: string; side: Side; lots: number; openPrice: number; sl: number | null; tp: number | null; profit: number }[];
  pending: { id: string; side: Side; type: "LIMIT" | "STOP"; price: number; lots: number; sl: number | null; tp: number | null }[];
  onClose: (id: string) => void;
  onCancel: (id: string) => void;
  /** New stop, target and (for an order) price; null clears a stop or target. */
  onModify: (id: string, next: { sl: number | null; tp: number | null; price: number | null }) => void;
};
type Line = { key: string; id: string; kind: "pos" | "sl" | "tp" | "order"; price: number; side: Side; lots: number; open: number; text: string; tone: string; pending: boolean };
type Drag = { line: Line; y0: number; price: number; makes: "sl" | "tp" | "move" };

const BLUE = "#2962ff", RED = "#f23645", GREEN = "#089981", GREY = "#787b86";
const px = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const r2 = (n: number) => Math.round(n * 100) / 100;

/**
 * The member's demo trades on the chart, as XM and TradingView show them: a line for each position with its lots,
 * running profit and a × to close it; lines for its stop and target, dragged to move them; and pending orders,
 * dragged to a new price or × to cancel. Dragging a position's own label up or down sets a target or a stop there.
 */
export function TradeLines({ getHandle, version, trade }: { getHandle: () => ChartHandle | null; version: number; trade: TradeOverlay }) {
  const { t } = useViewer();
  const [size, setSize] = useState({ W: 0, H: 0, n: 0 });
  const [drag, setDrag] = useState<Drag | null>(null);
  const dragRef = useRef<Drag | null>(null);
  useEffect(() => { dragRef.current = drag; }, [drag]);
  const tradeRef = useRef(trade);
  useEffect(() => { tradeRef.current = trade; }, [trade]);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const h = getHandle();
    if (!h) return;
    let raf = 0;
    const bump = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        try {
          const W = (box.current?.clientWidth ?? 0) - h.chart.priceScale("right").width(), H = h.chart.paneSize(0).height;
          setSize((s) => ({ W, H, n: s.n + 1 }));
        } catch { /* the chart is being rebuilt */ }
      });
    };
    const ts = h.chart.timeScale();
    ts.subscribeVisibleLogicalRangeChange(bump);
    ts.subscribeSizeChange(bump);
    h.chart.subscribeCrosshairMove(bump);
    const timer = window.setInterval(bump, 1000);
    bump();
    return () => {
      cancelAnimationFrame(raf);
      window.clearInterval(timer);
      try { ts.unsubscribeVisibleLogicalRangeChange(bump); ts.unsubscribeSizeChange(bump); h.chart.unsubscribeCrosshairMove(bump); } catch { /* gone */ }
    };
  }, [getHandle, version]);

  // While dragging, the line follows the pointer; letting go saves the new price.
  useEffect(() => {
    if (!drag) return;
    const move = (e: PointerEvent) => {
      const h = getHandle(), el = box.current, g = dragRef.current;
      if (!h || !el || !g) return;
      const y = e.clientY - el.getBoundingClientRect().top;
      const p = h.series.coordinateToPrice(y);
      if (p === null) return;
      let makes = g.makes;
      if (g.line.kind === "pos") {
        const above = p > g.line.open;
        makes = (g.line.side === "BUY") === above ? "tp" : "sl";
      }
      setDrag({ ...g, price: r2(p), makes });
    };
    const up = () => {
      const g = dragRef.current, trade = tradeRef.current;
      setDrag(null);
      if (!g || Math.abs(g.price - g.line.price) < 0.01) return;
      const pos = trade.positions.find((x) => x.id === g.line.id), ord = trade.pending.find((x) => x.id === g.line.id);
      const cur = pos ?? ord;
      if (!cur) return;
      const base = { sl: cur.sl, tp: cur.tp, price: ord ? ord.price : null };
      if (g.makes === "sl") trade.onModify(cur.id, { ...base, sl: g.price });
      else if (g.makes === "tp") trade.onModify(cur.id, { ...base, tp: g.price });
      else if (ord) trade.onModify(cur.id, { ...base, price: g.price });
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    return () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
  }, [drag !== null, getHandle]); // eslint-disable-line react-hooks/exhaustive-deps -- re-bound when a drag starts or ends

  const h = getHandle();
  if (!h) return null;
  const { W, H } = size;

  const list: Line[] = [];
  for (const p of trade.positions) {
    list.push({ key: `p${p.id}`, id: p.id, kind: "pos", price: p.openPrice, side: p.side, lots: p.lots, open: p.openPrice, text: signedUsd(p.profit), tone: BLUE, pending: false });
    if (p.sl !== null) list.push({ key: `s${p.id}`, id: p.id, kind: "sl", price: p.sl, side: p.side, lots: p.lots, open: p.openPrice, text: signedUsd(pnl(p.side, p.lots, p.openPrice, p.sl)), tone: RED, pending: false });
    if (p.tp !== null) list.push({ key: `t${p.id}`, id: p.id, kind: "tp", price: p.tp, side: p.side, lots: p.lots, open: p.openPrice, text: signedUsd(pnl(p.side, p.lots, p.openPrice, p.tp)), tone: GREEN, pending: false });
  }
  for (const o of trade.pending) {
    list.push({ key: `o${o.id}`, id: o.id, kind: "order", price: o.price, side: o.side, lots: o.lots, open: o.price, text: `${o.side} ${o.type === "LIMIT" ? "Limit" : "Stop"}`, tone: GREY, pending: true });
    if (o.sl !== null) list.push({ key: `os${o.id}`, id: o.id, kind: "sl", price: o.sl, side: o.side, lots: o.lots, open: o.price, text: signedUsd(pnl(o.side, o.lots, o.price, o.sl)), tone: RED, pending: true });
    if (o.tp !== null) list.push({ key: `ot${o.id}`, id: o.id, kind: "tp", price: o.tp, side: o.side, lots: o.lots, open: o.price, text: signedUsd(pnl(o.side, o.lots, o.price, o.tp)), tone: GREEN, pending: true });
  }

  const remove = (l: Line) => {
    const pos = trade.positions.find((x) => x.id === l.id), ord = trade.pending.find((x) => x.id === l.id);
    if (l.kind === "pos") return trade.onClose(l.id);
    if (l.kind === "order") return trade.onCancel(l.id);
    const cur = pos ?? ord;
    if (!cur) return;
    trade.onModify(cur.id, { sl: l.kind === "sl" ? null : cur.sl, tp: l.kind === "tp" ? null : cur.tp, price: ord ? ord.price : null });
  };
  const name = (l: Line) => (l.kind === "sl" ? "SL" : l.kind === "tp" ? "TP" : l.lots.toFixed(2));
  const closeLabel = (l: Line) => (l.kind === "pos" ? t("Арилжааг хаах", "Close the trade") : l.kind === "order" ? t("Захиалгыг цуцлах", "Cancel the order") : t(`${name(l)}-г арилгах`, `Remove the ${name(l)}`));

  const row = (l: Line, y: number, ghost = false, label?: string) => (
    <div key={ghost ? `g${l.key}` : l.key} className="absolute left-0" style={{ top: y, width: W }}>
      <div className="absolute inset-x-0 top-0" style={{ borderTop: `1px ${l.pending || l.kind !== "pos" || ghost ? "dashed" : "solid"} ${l.tone}`, opacity: ghost ? 0.9 : 1 }} />
      <div className="absolute right-2 flex -translate-y-1/2 items-stretch overflow-hidden rounded text-[11px] font-semibold tabular-nums shadow"
        style={{ border: `1px solid ${l.tone}`, background: "var(--color-zinc-950)", pointerEvents: ghost ? "none" : "auto" }}>
        <span
          className="flex cursor-ns-resize touch-none select-none items-center px-1.5 text-white" style={{ background: l.tone }}
          title={l.kind === "pos" ? t("Дээш/доош чирж TP эсвэл SL тавина", "Drag up or down to set a target or a stop") : t("Чирж үнийг өөрчилнө", "Drag to move it")}
          onPointerDown={(e) => { e.preventDefault(); e.stopPropagation(); setDrag({ line: l, y0: e.clientY, price: l.price, makes: l.kind === "sl" ? "sl" : l.kind === "tp" ? "tp" : "move" }); }}>
          {label ?? name(l)}
        </span>
        <span className={`flex items-center px-1.5 ${l.text.startsWith("-") || l.text.startsWith("−") ? "text-red-400" : l.kind === "order" ? "text-zinc-300" : "text-emerald-400"}`}>{l.text}</span>
        {!ghost && <button type="button" aria-label={closeLabel(l)} title={closeLabel(l)} onClick={() => remove(l)}
          className="flex w-6 items-center justify-center border-l text-zinc-400 hover:bg-zinc-800 hover:text-zinc-50" style={{ borderColor: l.tone }}>×</button>}
      </div>
      <span className="absolute -translate-y-1/2 rounded-sm px-1 text-[11px] font-semibold tabular-nums text-white" style={{ left: W + 1, background: l.tone, pointerEvents: "none" }}>{px(l.price)}</span>
    </div>
  );

  let ghost: React.ReactNode = null;
  if (drag) {
    const y = h.series.priceToCoordinate(drag.price);
    if (y !== null) {
      const l = drag.line;
      const tone = drag.makes === "sl" ? RED : drag.makes === "tp" ? GREEN : l.tone;
      const at = drag.makes === "move" ? null : pnl(l.side, l.lots, l.kind === "pos" ? l.open : l.open, drag.price);
      ghost = row({ ...l, tone, price: drag.price, text: at === null ? px(drag.price) : signedUsd(at) }, y, true, drag.makes === "sl" ? "SL" : drag.makes === "tp" ? "TP" : name(l));
    }
  }

  return (
    <div ref={box} className="pointer-events-none absolute inset-0 z-[7] overflow-hidden" style={{ height: H || undefined }}>
      {list.map((l) => {
        const y = h.series.priceToCoordinate(l.price);
        if (y === null || y < -10 || y > H + 10) return null;
        return row(l, y);
      })}
      {ghost}
    </div>
  );
}
