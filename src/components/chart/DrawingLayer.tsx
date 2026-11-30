"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { IChartApi, ISeriesApi, Logical, SeriesType } from "lightweight-charts";
import {
  FIB_TIME, PATTERN_LABELS, angleDeg, fibExtLevels, fibLevels, logicalToTime, magnet, measure, newPosition, pointsNeeded, pointsOf,
  positionStats, regressionLine, shiftDrawing, simplify, timeToLogical, withPoints, type DrawColor, type DrawKind, type Drawing, type Pt,
} from "@/lib/chartDraw";
import { useViewer } from "../PrefsProvider";

export type ChartHandle = { chart: IChartApi; series: ISeriesApi<SeriesType>; rows: { time: number; open: number; high: number; low: number; close: number }[]; step: number };
export type Plan = { side: "BUY" | "SELL"; entry: number; sl: number; tp: number };
/** A drawing tool, or one of the two tools that leave nothing behind: the ruler and the zoom box. */
export type Tool = DrawKind | "measure" | "zoom";
export type Cursor = "cross" | "dot" | "arrow" | "eraser";
export type MagnetMode = "off" | "weak" | "strong";
export type Style = { color: DrawColor; w: 1 | 2 | 3 | 4; icon: string };

export const COLOR: Record<DrawColor, string> = {
  amber: "var(--color-amber-400)", blue: "var(--color-sky-400)", green: "var(--color-emerald-400)", red: "var(--color-red-400)", white: "var(--color-zinc-100)",
  purple: "#a78bfa", pink: "#f472b6", orange: "#fb923c", cyan: "#22d3ee", gray: "#a1a1aa",
};
const FIB_COLORS = ["#a1a1aa", "#f87171", "#fb923c", "#4ade80", "#2dd4bf", "#38bdf8", "#a1a1aa", "#a78bfa", "#f472b6", "#facc15", "#e879f9", "#60a5fa"];
const UP = "var(--color-emerald-500)", DOWN = "var(--color-red-500)", INK = "var(--color-zinc-950)";
const px = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const TEXTY: ReadonlySet<DrawKind> = new Set(["text", "callout"]);
type XY = { x: number; y: number };
type Draft = { kind: Tool; pts: Pt[]; down: XY | null };

/** "3h 20m", "2d 4h": a span of time in its two largest units. */
function span(ms: number): string {
  const m = Math.round(Math.abs(ms) / 6e4), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mm = m % 60;
  return d ? `${d}d ${h}h` : h ? `${h}h ${mm}m` : `${mm}m`;
}

/**
 * The drawings over the chart, in an SVG laid on the canvas. Each point is a time and a price, turned into a
 * position on every redraw, so a line stays on its candles across zoom, scroll and timeframe. With a tool picked
 * the layer takes the clicks (or a press and drag, which suits a finger); otherwise only the drawings do, to select
 * and drag them, and the chart pans as usual.
 */
export function DrawingLayer({ getHandle, version, tool, setTool, drawings, setDrawings, selected, setSelected, magnetMode, style, keep, locked, hidden, cursor, onPlan, svgRef, editNonce, onZoomed }: {
  getHandle: () => ChartHandle | null; version: number;
  tool: Tool | null; setTool: (k: Tool | null) => void;
  drawings: Drawing[]; setDrawings: (f: (d: Drawing[]) => Drawing[]) => void;
  selected: string | null; setSelected: (id: string | null) => void;
  magnetMode: MagnetMode; style: Style;
  /** Stay in drawing mode after placing a drawing. */
  keep: boolean;
  /** Every drawing locked in place. */
  locked: boolean;
  hidden: boolean; cursor: Cursor;
  onPlan?: (p: Plan) => void;
  svgRef?: React.RefObject<SVGSVGElement | null>;
  /** Opens the note editor of a text drawing (from the style bar). */
  editNonce?: { id: string; n: number } | null;
  /** The zoom box fixed the price scale: the chart's "auto" is off until turned on again. */
  onZoomed?: () => void;
}) {
  const { t } = useViewer();
  const own = useRef<SVGSVGElement>(null);
  const box = svgRef ?? own;
  const [size, setSize] = useState({ W: 0, H: 0 });
  const [draft, setDraft] = useState<Draft | null>(null);
  const [ruler, setRuler] = useState<{ a: Pt; b: Pt } | null>(null); // the last measurement, until the next click
  const [editing, setEditing] = useState<string | null>(null);
  const drag = useRef<{ id: string; part: number | "all"; start: Pt; orig: Drawing } | null>(null);
  useEffect(() => { if (editNonce) setEditing(editNonce.id); }, [editNonce]);

  // Redraw when the chart scrolls, zooms, resizes or rescales.
  useEffect(() => {
    const h = getHandle();
    if (!h) return;
    let raf = 0;
    const bump = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const el = box.current;
        try {
          const W = el ? el.clientWidth - h.chart.priceScale("right").width() : 0;
          const H = el ? h.chart.paneSize(0).height : 0;
          setSize((s) => (s.W === W && s.H === H ? { ...s } : { W, H }));
        } catch { /* the chart is being rebuilt */ }
      });
    };
    const ts = h.chart.timeScale();
    const letGo = () => { setSelected(null); setRuler(null); };
    h.chart.subscribeClick(letGo);
    ts.subscribeVisibleLogicalRangeChange(bump);
    ts.subscribeSizeChange(bump);
    h.chart.subscribeCrosshairMove(bump);
    const timer = window.setInterval(bump, 1000);
    bump();
    return () => {
      cancelAnimationFrame(raf);
      window.clearInterval(timer);
      try { h.chart.unsubscribeClick(letGo); ts.unsubscribeVisibleLogicalRangeChange(bump); ts.unsubscribeSizeChange(bump); h.chart.unsubscribeCrosshairMove(bump); } catch { /* the chart is already gone */ }
    };
  }, [getHandle, version, setSelected, box]);

  const h = getHandle();
  const opens = useCallback(() => (getHandle()?.rows ?? []).map((r) => r.time), [getHandle]);
  const toXY = useCallback((p: Pt): XY | null => {
    const hh = getHandle();
    if (!hh) return null;
    const l = timeToLogical(p.t, hh.rows.map((r) => r.time), hh.step);
    const x = l === null ? null : hh.chart.timeScale().logicalToCoordinate(l as Logical);
    const y = hh.series.priceToCoordinate(p.p);
    return x === null || y === null ? null : { x, y };
  }, [getHandle]);

  const fromEvent = useCallback((e: { clientX: number; clientY: number }, snap: boolean): Pt | null => {
    const hh = getHandle(), el = box.current;
    if (!hh || !el) return null;
    const r = el.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    const l = hh.chart.timeScale().coordinateToLogical(x);
    const price = hh.series.coordinateToPrice(y);
    if (l === null || price === null) return null;
    const time = logicalToTime(l, hh.rows.map((row) => row.time), hh.step);
    if (time === null) return null;
    let p: number = price;
    if (snap && magnetMode !== "off") {
      const bar = hh.rows[Math.round(l)] ?? null;
      const below = hh.series.coordinateToPrice(y + 14);
      p = magnet(price, bar, magnetMode === "strong" ? Infinity : below === null ? 0 : Math.abs(price - below));
    }
    return { t: Math.round(time), p: Math.round(p * 100) / 100 };
  }, [getHandle, magnetMode, box]);

  const update = useCallback((id: string, f: (d: Drawing) => Drawing) => setDrawings((ds) => ds.map((d) => (d.id === id ? f(d) : d))), [setDrawings]);

  // Dragging a drawing or one of its points.
  useEffect(() => {
    const move = (e: PointerEvent) => {
      const g = drag.current;
      if (!g) return;
      const pt = fromEvent(e, g.part !== "all");
      if (!pt) return;
      const o = g.orig;
      update(g.id, () => {
        if (g.part === "all") return shiftDrawing(o, pt.t - g.start.t, pt.p - g.start.p);
        if (o.kind === "long" || o.kind === "short") {
          if (g.part === 0) return { ...o, a: pt, c: { t: pt.t, p: o.c!.p } };
          if (g.part === 1) return { ...o, b: pt };
          return { ...o, c: { t: o.a.t, p: pt.p } };
        }
        const pts = [...pointsOf(o)];
        pts[g.part] = pt;
        return withPoints(o, pts);
      });
    };
    const up = () => { drag.current = null; };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    return () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
  }, [fromEvent, update]);

  const finish = useCallback((kind: Tool, pts: Pt[]) => {
    setDraft(null);
    const hh = getHandle();
    if (!hh) return;
    if (kind === "measure") { if (pts.length >= 2) setRuler({ a: pts[0], b: pts[1] }); if (!keep) setTool(null); return; }
    if (kind === "zoom") {
      const a = toXY(pts[0]), b = toXY(pts[1] ?? pts[0]);
      if (a && b && Math.abs(a.x - b.x) > 8 && Math.abs(a.y - b.y) > 8) {
        const l1 = hh.chart.timeScale().coordinateToLogical(Math.min(a.x, b.x)), l2 = hh.chart.timeScale().coordinateToLogical(Math.max(a.x, b.x));
        if (l1 !== null && l2 !== null) hh.chart.timeScale().setVisibleLogicalRange({ from: l1, to: l2 });
        const lo = Math.min(pts[0].p, pts[1].p), hi = Math.max(pts[0].p, pts[1].p);
        try { hh.chart.priceScale("right").setVisibleRange({ from: lo, to: hi }); onZoomed?.(); } catch { /* an older chart */ }
      }
      setTool(null);
      return;
    }
    const need = pointsNeeded(kind);
    let use = pts;
    if (need === "free") use = simplify(pts, 300);
    if (need === "multi" || need === "free") { if (use.length < 2) return; }
    else if (use.length < need) return;
    const first = use[0], last = use[use.length - 1];
    if (typeof need === "number" && need === 2 && first.t === last.t && first.p === last.p) return;
    const d = withPoints({ id: crypto.randomUUID(), kind, a: first, color: style.color, ...(style.w !== 2 ? { w: style.w } : {}), ...(TEXTY.has(kind) ? { text: "" } : {}) }, use);
    setDrawings((ds) => [...ds, d]);
    setSelected(d.id);
    if (TEXTY.has(kind)) setEditing(d.id);
    if (!keep || TEXTY.has(kind)) setTool(null);
  }, [getHandle, keep, setDrawings, setSelected, setTool, style, toXY, onZoomed]);

  // Measuring without picking a tool, as MT5 and TradingView allow: a long press on a phone, or Shift and drag with
  // a mouse, starts a ruler from that point; it follows the finger and stays until the next tap. The chart stops
  // panning while it measures.
  const gestureRef = useRef({ fromEvent, tool, finish });
  useEffect(() => { gestureRef.current = { fromEvent, tool, finish }; });
  useEffect(() => {
    const host = box.current?.parentElement;
    const h = getHandle();
    if (!host || !h) return;
    let timer = 0, start: XY | null = null, last: PointerEvent | null = null, pts: Pt[] | null = null;
    const begin = (e: PointerEvent) => {
      const pt = gestureRef.current.fromEvent(e, true);
      if (!pt) return;
      pts = [pt, pt];
      try { h.chart.applyOptions({ handleScroll: false, handleScale: false }); } catch { /* the chart is being rebuilt */ }
      setRuler(null);
      setDraft({ kind: "measure", pts, down: null });
      try { navigator.vibrate?.(12); } catch { /* no vibration */ }
    };
    const down = (e: PointerEvent) => {
      if (gestureRef.current.tool || e.button > 0) return;
      start = { x: e.clientX, y: e.clientY };
      last = e;
      if (e.pointerType === "mouse") { if (e.shiftKey) { e.preventDefault(); begin(e); } return; }
      window.clearTimeout(timer);
      timer = window.setTimeout(() => { if (last) begin(last); }, 450);
    };
    const move = (e: PointerEvent) => {
      last = e;
      if (!pts) { if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 8) window.clearTimeout(timer); return; }
      const pt = gestureRef.current.fromEvent(e, true);
      if (pt) { pts = [pts[0], pt]; setDraft({ kind: "measure", pts, down: null }); }
    };
    const up = () => {
      window.clearTimeout(timer);
      start = null;
      if (!pts) return;
      const done = pts;
      pts = null;
      try { h.chart.applyOptions({ handleScroll: true, handleScale: true }); } catch { /* the chart is being rebuilt */ }
      setDraft(null);
      setRuler({ a: done[0], b: done[1] });
    };
    const menu = (e: Event) => { if (pts || start) e.preventDefault(); };
    host.addEventListener("pointerdown", down, true);
    window.addEventListener("pointermove", move, true);
    window.addEventListener("pointerup", up, true);
    window.addEventListener("pointercancel", up, true);
    host.addEventListener("contextmenu", menu);
    return () => {
      window.clearTimeout(timer);
      host.removeEventListener("pointerdown", down, true);
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("pointercancel", up, true);
      host.removeEventListener("contextmenu", menu);
    };
  }, [getHandle, version, box]);

  // Escape lets go; Delete removes the selected drawing; Enter finishes a path.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (e.key === "Escape") { setDraft(null); setTool(null); setSelected(null); setRuler(null); }
      if (e.key === "Enter" && draft) finish(draft.kind, draft.pts.slice(0, -1));
      if ((e.key === "Delete" || e.key === "Backspace") && selected) { e.preventDefault(); setDrawings((ds) => ds.filter((d) => d.id !== selected)); setSelected(null); }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [selected, setDrawings, setSelected, setTool, draft, finish]);

  const local = (e: { clientX: number; clientY: number }): XY => {
    const r = box.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const down = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!tool) return;
    e.preventDefault();
    e.stopPropagation();
    setRuler(null);
    const pt = fromEvent(e, true);
    const hh = getHandle();
    if (!pt || !hh) return;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* capture is a nicety */ }
    const need = tool === "measure" || tool === "zoom" ? 2 : pointsNeeded(tool);
    if (need === 1) {
      let d: Drawing;
      if (tool === "long" || tool === "short") {
        const y = hh.series.priceToCoordinate(pt.p) ?? 0;
        const far = hh.series.coordinateToPrice(y + 50);
        d = newPosition(tool, pt, Math.max(0.5, far === null ? 3 : Math.round(Math.abs(pt.p - far) * 100) / 100), hh.step);
      } else {
        d = { id: crypto.randomUUID(), kind: tool as DrawKind, a: pt, color: style.color, ...(style.w !== 2 ? { w: style.w } : {}), ...(tool === "icon" ? { icon: style.icon } : {}) };
        if (tool === "text") d.text = "";
      }
      setDrawings((ds) => [...ds, d]);
      setSelected(d.id);
      if (tool === "text") { setEditing(d.id); setTool(null); }
      else if (!keep) setTool(null);
      return;
    }
    if (need === "free") { setDraft({ kind: tool, pts: [pt], down: local(e) }); return; }
    if (!draft) { setDraft({ kind: tool, pts: [pt, pt], down: local(e) }); return; }
    const fixed = draft.pts.slice(0, -1);
    if (need === "multi") {
      const lastFixed = toXY(fixed[fixed.length - 1]), here = local(e);
      if (lastFixed && Math.hypot(lastFixed.x - here.x, lastFixed.y - here.y) < 8) return finish(tool, fixed);
      setDraft({ ...draft, pts: [...fixed, pt, pt], down: here });
      return;
    }
    const next = [...fixed, pt];
    if (next.length >= need) return finish(tool, next);
    setDraft({ ...draft, pts: [...next, pt], down: local(e) });
  };
  const move = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!draft) return;
    const pt = fromEvent(e, true);
    if (!pt) return;
    if (pointsNeeded(draft.kind as DrawKind) === "free" && draft.kind !== "measure" && draft.kind !== "zoom") {
      const lastXY = toXY(draft.pts[draft.pts.length - 1]), here = local(e);
      if (!lastXY || Math.hypot(lastXY.x - here.x, lastXY.y - here.y) > 2) setDraft({ ...draft, pts: [...draft.pts, pt] });
      return;
    }
    setDraft({ ...draft, pts: [...draft.pts.slice(0, -1), pt] });
  };
  const up = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!draft || !draft.down) return;
    const kind = draft.kind;
    const need = kind === "measure" || kind === "zoom" ? 2 : pointsNeeded(kind);
    if (need === "free") return finish(kind, draft.pts);
    const here = local(e);
    const dragged = Math.hypot(here.x - draft.down.x, here.y - draft.down.y) > 10;
    if (!dragged || need === "multi") return;
    // A press and drag places the next point where it is let go.
    const pt = fromEvent(e, true);
    if (!pt) return;
    const next = [...draft.pts.slice(0, -1), pt];
    if (next.length >= need) return finish(kind, next);
    setDraft({ ...draft, pts: [...next, pt], down: null });
  };
  const dbl = () => {
    if (draft && pointsNeeded(draft.kind as DrawKind) === "multi") finish(draft.kind, draft.pts.slice(0, -2));
  };

  const grab = (d: Drawing, part: number | "all") => (e: React.PointerEvent) => {
    if (tool) return;
    e.preventDefault();
    e.stopPropagation();
    if (cursor === "eraser") { setDrawings((ds) => ds.filter((x) => x.id !== d.id)); setSelected(null); return; }
    setSelected(d.id);
    if (d.lock || locked) return;
    const start = fromEvent(e, false);
    if (start) drag.current = { id: d.id, part, start, orig: d };
  };

  if (!h) return null;
  const { W, H } = size;
  const live = !tool && !locked;

  /** Where the line from `a` through `b` leaves the plot, forwards (and backwards with `both`). */
  const extend = (a: XY, b: XY, both: boolean): [XY, XY] => {
    const dx = b.x - a.x, dy = b.y - a.y;
    if (dx === 0 && dy === 0) return [a, b];
    const ts: number[] = [];
    if (dx) ts.push((0 - a.x) / dx, (W - a.x) / dx);
    if (dy) ts.push((0 - a.y) / dy, (H - a.y) / dy);
    const fwd = Math.min(...ts.filter((k) => k > 1).concat([1e4]));
    const back = both ? Math.max(...ts.filter((k) => k < 0).concat([-1e4])) : 0;
    return [{ x: a.x + dx * back, y: a.y + dy * back }, { x: a.x + dx * fwd, y: a.y + dy * fwd }];
  };
  const label = (x: number, y: number, text: string, c: string, anchor: "start" | "middle" | "end" = "end", size2 = 11) => (
    <text x={x} y={y} textAnchor={anchor} dominantBaseline="middle" style={{ fill: c, paintOrder: "stroke", stroke: INK, strokeWidth: 3, fontSize: size2, fontWeight: 600 }}>{text}</text>
  );
  const pill = (x: number, y: number, lines: string[], c: string) => {
    const w = Math.max(...lines.map((l) => l.length)) * 6.6 + 14, hh = lines.length * 15 + 8;
    const bx = Math.min(Math.max(2, x - w / 2), Math.max(2, W - w - 2));
    y = Math.min(Math.max(4, y), Math.max(4, H - hh - 4)); // kept inside the plot
    return (
      <g style={{ pointerEvents: "none" }}>
        <rect x={bx} y={y} width={w} height={hh} rx={5} style={{ fill: c, fillOpacity: 0.92 }} />
        {lines.map((l, i) => <text key={i} x={bx + w / 2} y={y + 12 + i * 15} textAnchor="middle" style={{ fill: "#fff", fontSize: 11, fontWeight: 600 }}>{l}</text>)}
      </g>
    );
  };

  function measureBox(a: Pt, b: Pt, kind: "prange" | "drange" | "dprange", key: string, extra: Record<string, unknown> = {}) {
    const A = toXY(a), B = toXY(b);
    if (!A || !B) return null;
    const m = measure(a, b, opens(), h!.step);
    const c = m.dp >= 0 ? "#2962ff" : "#f23645";
    const x = Math.min(A.x, B.x), y = Math.min(A.y, B.y), w = Math.abs(B.x - A.x), hh = Math.abs(B.y - A.y);
    // As MT5 says it: points (a point is $0.01 on gold), the percent, and the bars.
    const pts = `${Math.round(m.dp * 100)} points (${m.pct >= 0 ? "+" : ""}${m.pct.toFixed(2)}%)`;
    const lines = kind === "prange" ? [`${m.dp >= 0 ? "+" : ""}${px(m.dp)} · ${pts}`]
      : kind === "drange" ? [`${m.bars} bars, ${span(m.ms)}`]
      : [`${m.dp >= 0 ? "+" : ""}${px(m.dp)} · ${pts}`, `${m.bars} bars, ${span(m.ms)}`];
    const midX = (A.x + B.x) / 2, midY = (A.y + B.y) / 2;
    return (
      <g key={key}>
        <rect x={x} y={kind === "drange" ? 0 : y} width={Math.max(1, w)} height={kind === "drange" ? H : Math.max(1, hh)} style={{ fill: c, fillOpacity: 0.15, ...(extra.style as object) }} {...(extra.on as object)} />
        {kind !== "drange" && <line x1={midX} y1={A.y} x2={midX} y2={B.y} style={{ stroke: c, strokeWidth: 1.5 }} markerEnd="url(#arr)" />}
        {kind !== "prange" && <line x1={A.x} y1={midY} x2={B.x} y2={midY} style={{ stroke: c, strokeWidth: 1.5 }} />}
        {pill(midX, m.dp >= 0 ? y - lines.length * 15 - 14 : y + Math.max(hh, 0) + 6, lines, c)}
      </g>
    );
  }

  function shape(d: Drawing, isDraft = false) {
    const c = COLOR[d.color] ?? COLOR.amber;
    const pts = pointsOf(d).map(toXY);
    const [a, b, c3] = pts;
    const sel = !isDraft && d.id === selected;
    const sw = (d.w ?? 2) * 0.85 + (sel ? 0.75 : 0);
    const dash = d.dash === 1 ? "7 5" : d.dash === 2 ? "1.5 4" : undefined;
    const st = { stroke: c, strokeWidth: sw, strokeDasharray: dash, fill: "none", strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
    const hitPE = live || (!tool && cursor === "eraser") ? "stroke" : "none";
    const hit = { stroke: "transparent", strokeWidth: 16, fill: "none", pointerEvents: hitPE, cursor: d.lock || locked ? "pointer" : "move" } as const;
    const areaPE = live || (!tool && cursor === "eraser") ? "all" : "none";
    const on = isDraft ? {} : { onPointerDown: grab(d, "all") };
    const handles = () => sel && !d.lock && !locked && pts.map((p, i) => p && (
      <circle key={`h${i}`} cx={p.x} cy={p.y} r={6} className="cursor-move" style={{ fill: INK, stroke: c, strokeWidth: 2, pointerEvents: "all" }} onPointerDown={grab(d, i)} />
    ));
    const seg = (p: XY, q: XY, k = "") => <g key={`s${k}`}><line x1={p.x} y1={p.y} x2={q.x} y2={q.y} style={st} /><line x1={p.x} y1={p.y} x2={q.x} y2={q.y} style={hit} {...on} /></g>;
    const poly = (ps: (XY | null)[], closed = false, fill = false) => {
      const ok = ps.filter((p): p is XY => !!p);
      if (ok.length < 2) return null;
      const dd = `M${ok.map((p) => `${p.x},${p.y}`).join("L")}${closed ? "Z" : ""}`;
      return <g><path d={dd} style={{ ...st, fill: fill ? c : "none", fillOpacity: fill ? 0.12 : 0 }} /><path d={dd} style={{ ...hit, fill: fill ? "transparent" : "none", pointerEvents: fill ? areaPE : hitPE }} {...on} /></g>;
    };
    if (!a) return null;
    switch (d.kind) {
      case "trend": case "ray": case "extended": case "info": case "angle": case "arrow": {
        if (!b) return null;
        const [s, e] = d.kind === "ray" ? [a, extend(a, b, false)[1]] : d.kind === "extended" ? extend(a, b, true) : [a, b];
        return (
          <g key={d.id}>
            <line x1={s.x} y1={s.y} x2={e.x} y2={e.y} style={st} markerEnd={d.kind === "arrow" ? `url(#arr-${d.color})` : undefined} />
            <line x1={s.x} y1={s.y} x2={e.x} y2={e.y} style={hit} {...on} />
            {d.kind === "info" && d.b && (() => { const m = measure(d.a, d.b, opens(), h!.step); return pill((a.x + b.x) / 2, Math.max(a.y, b.y) + 8, [`${m.dp >= 0 ? "+" : ""}${px(m.dp)} (${m.pct.toFixed(2)}%)`, `${m.bars} bars · ${angleDeg(b.x - a.x, b.y - a.y).toFixed(1)}°`], "#2962ff"); })()}
            {d.kind === "angle" && <>
              <line x1={a.x} y1={a.y} x2={a.x + 60} y2={a.y} style={{ ...st, strokeDasharray: "3 3", strokeWidth: 1 }} />
              {label(a.x + 64, a.y + (b.y < a.y ? 10 : -10), `${angleDeg(b.x - a.x, b.y - a.y).toFixed(1)}°`, c, "start")}
            </>}
            {handles()}
          </g>
        );
      }
      case "hline": case "hray":
        return (
          <g key={d.id}>
            <line x1={d.kind === "hray" ? a.x : 0} y1={a.y} x2={W} y2={a.y} style={st} />
            <line x1={d.kind === "hray" ? a.x : 0} y1={a.y} x2={W} y2={a.y} style={hit} {...on} />
            {label(W - 6, a.y - 9, px(d.a.p), c)}
            {handles()}
          </g>
        );
      case "vline": case "cross":
        return (
          <g key={d.id}>
            <line x1={a.x} y1={0} x2={a.x} y2={H} style={st} />
            <line x1={a.x} y1={0} x2={a.x} y2={H} style={hit} {...on} />
            {d.kind === "cross" && <><line x1={0} y1={a.y} x2={W} y2={a.y} style={st} /><line x1={0} y1={a.y} x2={W} y2={a.y} style={hit} {...on} />{label(W - 6, a.y - 9, px(d.a.p), c)}</>}
            {handles()}
          </g>
        );
      case "channel": {
        if (!b) return null;
        const C = c3 ?? b;
        const along = b.x === a.x ? a.y : a.y + ((b.y - a.y) * (C.x - a.x)) / (b.x - a.x);
        const off = c3 ? C.y - along : 0;
        const a2 = { x: a.x, y: a.y + off }, b2 = { x: b.x, y: b.y + off };
        return (
          <g key={d.id}>
            <path d={`M${a.x},${a.y}L${b.x},${b.y}L${b2.x},${b2.y}L${a2.x},${a2.y}Z`} style={{ fill: c, fillOpacity: 0.08, pointerEvents: areaPE, cursor: "move" }} {...on} />
            {seg(a, b, "1")}{seg(a2, b2, "2")}
            <line x1={a.x} y1={a.y + off / 2} x2={b.x} y2={b.y + off / 2} style={{ ...st, strokeDasharray: "4 4", strokeWidth: 1 }} />
            {handles()}
          </g>
        );
      }
      case "regression": {
        if (!d.b) return null;
        const r = regressionLine(h!.rows, d.a.t, d.b.t);
        if (!r) return seg(a, b!, "r");
        const A = toXY({ t: d.a.t, p: r.p1 }), B = toXY({ t: d.b.t, p: r.p2 });
        const Au = toXY({ t: d.a.t, p: r.p1 + 2 * r.dev }), Bu = toXY({ t: d.b.t, p: r.p2 + 2 * r.dev });
        const Ad = toXY({ t: d.a.t, p: r.p1 - 2 * r.dev }), Bd = toXY({ t: d.b.t, p: r.p2 - 2 * r.dev });
        if (!A || !B || !Au || !Bu || !Ad || !Bd) return null;
        return (
          <g key={d.id}>
            <path d={`M${Au.x},${Au.y}L${Bu.x},${Bu.y}L${Bd.x},${Bd.y}L${Ad.x},${Ad.y}Z`} style={{ fill: c, fillOpacity: 0.08, pointerEvents: areaPE, cursor: "move" }} {...on} />
            {seg(A, B, "m")}
            <line x1={Au.x} y1={Au.y} x2={Bu.x} y2={Bu.y} style={{ ...st, strokeWidth: 1 }} />
            <line x1={Ad.x} y1={Ad.y} x2={Bd.x} y2={Bd.y} style={{ ...st, strokeWidth: 1 }} />
            {sel && !d.lock && !locked && [A, B].map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={6} style={{ fill: INK, stroke: c, strokeWidth: 2, pointerEvents: "all", cursor: "ew-resize" }} onPointerDown={grab(d, i)} />)}
          </g>
        );
      }
      case "pitchfork": {
        if (!b) return null;
        if (!c3) return <g key={d.id}>{seg(a, b, "p")}{handles()}</g>;
        const m = { x: (b.x + c3.x) / 2, y: (b.y + c3.y) / 2 };
        const dir = { x: m.x - a.x, y: m.y - a.y };
        const far = (p: XY) => extend(p, { x: p.x + dir.x, y: p.y + dir.y }, false)[1];
        return (
          <g key={d.id}>
            {seg(a, far(a), "m")}{seg(b, far(b), "u")}{seg(c3, far(c3), "d")}{seg(b, c3, "bc")}
            {handles()}
          </g>
        );
      }
      case "fib": {
        if (!b || !d.b) return null;
        const x1 = Math.min(a.x, b.x), x2 = W;
        const lv = fibLevels(d.a.p, d.b.p);
        const ys = lv.map((l) => h!.series.priceToCoordinate(l.price));
        return (
          <g key={d.id}>
            <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} style={{ stroke: c, strokeWidth: 1, strokeDasharray: "4 4" }} />
            {lv.map((l, i) => {
              const y = ys[i], y2 = ys[i + 1];
              if (y === null) return null;
              const col = FIB_COLORS[i % FIB_COLORS.length];
              return (
                <g key={l.ratio}>
                  {y2 !== null && y2 !== undefined && <rect x={x1} y={Math.min(y, y2)} width={Math.max(0, x2 - x1)} height={Math.abs(y2 - y)} style={{ fill: col, fillOpacity: 0.06, pointerEvents: "none" }} />}
                  <line x1={x1} y1={y} x2={x2} y2={y} style={{ stroke: col, strokeWidth: 1.25 }} />
                  <line x1={x1} y1={y} x2={x2} y2={y} style={hit} {...on} />
                  {label(x1 + 4, y - 8, `${l.ratio} (${px(l.price)})`, col, "start")}
                </g>
              );
            })}
            {handles()}
          </g>
        );
      }
      case "fibext": {
        if (!b) return null;
        if (!c3 || !d.c || !d.b) return <g key={d.id}>{seg(a, b, "e")}{handles()}</g>;
        const x1 = c3.x;
        return (
          <g key={d.id}>
            <path d={`M${a.x},${a.y}L${b.x},${b.y}L${c3.x},${c3.y}`} style={{ ...st, strokeWidth: 1, strokeDasharray: "4 4" }} />
            {fibExtLevels(d.a.p, d.b.p, d.c.p).map((l, i) => {
              const y = h!.series.priceToCoordinate(l.price);
              if (y === null) return null;
              const col = FIB_COLORS[i % FIB_COLORS.length];
              return (
                <g key={l.ratio}>
                  <line x1={x1} y1={y} x2={W} y2={y} style={{ stroke: col, strokeWidth: 1.25 }} />
                  <line x1={x1} y1={y} x2={W} y2={y} style={hit} {...on} />
                  {label(x1 + 4, y - 8, `${l.ratio} (${px(l.price)})`, col, "start")}
                </g>
              );
            })}
            {handles()}
          </g>
        );
      }
      case "fibtime": {
        if (!b) return null;
        const unit = b.x - a.x;
        return (
          <g key={d.id}>
            {FIB_TIME.map((n, i) => {
              const x = a.x + n * unit;
              if (x < -2 || x > W + 2) return null;
              const col = FIB_COLORS[i % FIB_COLORS.length];
              return <g key={n}><line x1={x} y1={0} x2={x} y2={H} style={{ stroke: col, strokeWidth: 1.25 }} /><line x1={x} y1={0} x2={x} y2={H} style={hit} {...on} />{label(x + 3, 12, String(n), col, "start")}</g>;
            })}
            {handles()}
          </g>
        );
      }
      case "xabcd": case "abcd": case "hs": case "elliott": case "elliottabc": case "threedrives": {
        const names = PATTERN_LABELS[d.kind] ?? [];
        const ok = pts.filter((p): p is XY => !!p);
        return (
          <g key={d.id}>
            {d.kind === "xabcd" && ok.length >= 3 && <path d={`M${ok[0].x},${ok[0].y}L${ok[1].x},${ok[1].y}L${ok[2].x},${ok[2].y}Z`} style={{ fill: c, fillOpacity: 0.12, pointerEvents: "none" }} />}
            {d.kind === "xabcd" && ok.length >= 5 && <path d={`M${ok[2].x},${ok[2].y}L${ok[3].x},${ok[3].y}L${ok[4].x},${ok[4].y}Z`} style={{ fill: c, fillOpacity: 0.12, pointerEvents: "none" }} />}
            {d.kind === "hs" && ok.length >= 5 && (() => { const [s, e] = extend(ok[2], ok[4], true); return <line x1={s.x} y1={s.y} x2={e.x} y2={e.y} style={{ ...st, strokeDasharray: "5 4", strokeWidth: 1 }} />; })()}
            {poly(pts)}
            {ok.map((p, i) => {
              const name = names[i];
              if (!name) return null;
              const prev = ok[i - 1] ?? ok[i + 1], high = prev ? p.y <= prev.y : true;
              const round = d.kind === "elliott" || d.kind === "elliottabc";
              return round
                ? <g key={i} style={{ pointerEvents: "none" }}><circle cx={p.x} cy={p.y + (high ? -14 : 14)} r={9} style={{ fill: INK, stroke: c, strokeWidth: 1.5 }} />{label(p.x, p.y + (high ? -14 : 14), name, c, "middle")}</g>
                : <g key={i} style={{ pointerEvents: "none" }}>{label(p.x, p.y + (high ? -12 : 12), name, c, "middle", 12)}</g>;
            })}
            {handles()}
          </g>
        );
      }
      case "long": case "short": {
        const s = positionStats(d);
        const tp = toXY({ t: d.b!.t, p: s.tp }), sl = toXY({ t: d.a.t, p: s.sl });
        const end = toXY({ t: d.b!.t, p: s.entry });
        if (!tp || !sl || !end) return null;
        const x = Math.min(a.x, end.x), w = Math.max(8, Math.abs(end.x - a.x));
        const flip = x + 210 > W;
        const lx = flip ? W - 6 : x + 6, la = flip ? "end" as const : "start" as const;
        const rect = (y1: number, y2: number, col: string) => <rect x={x} y={Math.min(y1, y2)} width={w} height={Math.abs(y2 - y1)} style={{ fill: col, fillOpacity: 0.16, pointerEvents: areaPE, cursor: "move" }} {...on} />;
        return (
          <g key={d.id}>
            {rect(a.y, tp.y, UP)}
            {rect(a.y, sl.y, DOWN)}
            <line x1={x} y1={a.y} x2={x + w} y2={a.y} style={{ stroke: "var(--color-zinc-300)", strokeWidth: 1.5 }} />
            {label(lx, tp.y + (tp.y < a.y ? 10 : -10), `TP ${px(s.tp)} · +${s.reward.toFixed(2)}`, UP, la)}
            {label(lx, sl.y + (sl.y > a.y ? -10 : 10), `SL ${px(s.sl)} · −${s.risk.toFixed(2)}`, DOWN, la)}
            {label(lx, a.y - 9, `${s.side} ${px(s.entry)} · R:R 1:${s.rr.toFixed(2)}`, "var(--color-zinc-100)", la)}
            {sel && !d.lock && !locked && [[0, a], [1, tp], [2, sl]].map(([i, p]) => <circle key={i as number} cx={(p as XY).x} cy={(p as XY).y} r={6} style={{ fill: INK, stroke: c, strokeWidth: 2, pointerEvents: "all", cursor: "move" }} onPointerDown={grab(d, i as number)} />)}
          </g>
        );
      }
      case "prange": case "drange": case "dprange":
        if (!d.b) return null;
        return <g key={d.id}>{measureBox(d.a, d.b, d.kind, "m", { on, style: { pointerEvents: areaPE, cursor: "move" } })}{handles()}</g>;
      case "brush": case "highlighter": case "path": case "polyline": {
        const ok = pts.filter((p): p is XY => !!p);
        if (ok.length < 2) return null;
        const dd = `M${ok.map((p) => `${p.x},${p.y}`).join("L")}`;
        const hl = d.kind === "highlighter";
        return (
          <g key={d.id}>
            <path d={dd} style={{ ...st, strokeWidth: hl ? 12 : sw, strokeOpacity: hl ? 0.35 : 1 }} markerEnd={d.kind === "path" ? `url(#arr-${d.color})` : undefined} />
            <path d={dd} style={hit} {...on} />
            {(d.kind === "path" || d.kind === "polyline") && handles()}
          </g>
        );
      }
      case "arrowup": case "arrowdown": {
        const upw = d.kind === "arrowup", col = d.color === "amber" ? (upw ? UP : DOWN) : c;
        const s = upw ? 1 : -1, y0 = a.y + s * 4;
        const dd = `M${a.x},${y0} l-9,${s * 11} h5 v${s * 10} h8 v${-s * 10} h5 z`;
        return <g key={d.id}><path d={dd} style={{ fill: col, stroke: INK, strokeWidth: 1, pointerEvents: areaPE, cursor: "move" }} {...on} />{sel && <circle cx={a.x} cy={a.y} r={3} style={{ fill: col }} />}</g>;
      }
      case "rect": case "circle": case "ellipse": {
        if (!b) return null;
        const fill = { ...st, fill: c, fillOpacity: 0.12, pointerEvents: areaPE, cursor: "move" } as const;
        const el = d.kind === "rect" ? <rect x={Math.min(a.x, b.x)} y={Math.min(a.y, b.y)} width={Math.abs(b.x - a.x)} height={Math.abs(b.y - a.y)} style={fill} {...on} />
          : d.kind === "circle" ? <circle cx={a.x} cy={a.y} r={Math.hypot(b.x - a.x, b.y - a.y)} style={fill} {...on} />
          : <ellipse cx={(a.x + b.x) / 2} cy={(a.y + b.y) / 2} rx={Math.abs(b.x - a.x) / 2} ry={Math.abs(b.y - a.y) / 2} style={fill} {...on} />;
        return <g key={d.id}>{el}{handles()}</g>;
      }
      case "tri":
        return <g key={d.id}>{poly(pts, !!c3, !!c3)}{handles()}</g>;
      case "curve": {
        if (!b) return null;
        const dd = c3 ? `M${a.x},${a.y}Q${c3.x},${c3.y} ${b.x},${b.y}` : `M${a.x},${a.y}L${b.x},${b.y}`;
        return <g key={d.id}><path d={dd} style={st} /><path d={dd} style={hit} {...on} />{handles()}</g>;
      }
      case "text":
        return (
          <g key={d.id}>
            <text x={a.x} y={a.y} dominantBaseline="middle" style={{ fill: c, paintOrder: "stroke", stroke: INK, strokeWidth: 3, fontSize: 11 + (d.w ?? 2), fontWeight: 600, pointerEvents: areaPE, cursor: "move" }}
              {...on} onDoubleClick={() => setEditing(d.id)}>{d.text || t("Текст", "Text")}</text>
            {sel && <rect x={a.x - 4} y={a.y - 11} width={Math.max(40, (d.text?.length ?? 4) * 7.5 + 8)} height={22} rx={4} style={{ fill: "none", stroke: c, strokeDasharray: "3 3", pointerEvents: "none" }} />}
          </g>
        );
      case "callout": {
        if (!b) return null;
        const text = d.text || t("Тэмдэглэл", "Note");
        const w = Math.max(60, text.length * 7 + 16);
        return (
          <g key={d.id}>
            <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} style={{ stroke: c, strokeWidth: 1.5 }} />
            <rect x={b.x - w / 2} y={b.y - 13} width={w} height={26} rx={6} style={{ fill: c, pointerEvents: areaPE, cursor: "move" }} {...on} onDoubleClick={() => setEditing(d.id)} />
            <text x={b.x} y={b.y + 1} textAnchor="middle" dominantBaseline="middle" style={{ fill: INK, fontSize: 12, fontWeight: 700, pointerEvents: "none" }}>{text}</text>
            {handles()}
          </g>
        );
      }
      case "pricelabel": {
        const text = px(d.a.p), w = text.length * 7 + 14;
        return (
          <g key={d.id}>
            <path d={`M${a.x},${a.y} l8,-11 h${w} v22 h${-w} z`} style={{ fill: c, pointerEvents: areaPE, cursor: "move" }} {...on} />
            <text x={a.x + 8 + w / 2} y={a.y + 1} textAnchor="middle" dominantBaseline="middle" style={{ fill: INK, fontSize: 12, fontWeight: 700, pointerEvents: "none" }}>{text}</text>
          </g>
        );
      }
      case "flag":
        return <g key={d.id}><path d={`M${a.x},${a.y} v-26 h16 l-4,6 4,6 h-16`} style={{ fill: c, stroke: c, strokeWidth: 1.5, pointerEvents: areaPE, cursor: "move" }} {...on} /></g>;
      case "icon":
        return (
          <g key={d.id}>
            <text x={a.x} y={a.y} textAnchor="middle" dominantBaseline="central" style={{ fontSize: 14 + (d.w ?? 2) * 5, pointerEvents: areaPE, cursor: "move" }} {...on}>{d.icon ?? "⭐"}</text>
            {sel && <circle cx={a.x} cy={a.y} r={10 + (d.w ?? 2) * 3} style={{ fill: "none", stroke: c, strokeDasharray: "3 3", pointerEvents: "none" }} />}
          </g>
        );
    }
  }

  const sel = drawings.find((d) => d.id === selected);
  const planAt = sel && (sel.kind === "long" || sel.kind === "short") && onPlan && !tool ? toXY(sel.a) : null;
  const edit = editing ? drawings.find((d) => d.id === editing) : null;
  const editAt = edit ? toXY(edit.kind === "callout" && edit.b ? edit.b : edit.a) : null;
  const draftShape = draft && draft.kind !== "measure" && draft.kind !== "zoom"
    ? shape(withPoints({ id: "draft", kind: draft.kind, a: draft.pts[0], color: style.color, w: style.w, ...(draft.kind === "callout" ? { text: "" } : {}) }, draft.pts), true) : null;
  const zoomBox = draft?.kind === "zoom" ? (() => { const A = toXY(draft.pts[0]), B = toXY(draft.pts[draft.pts.length - 1]); return A && B ? <rect x={Math.min(A.x, B.x)} y={Math.min(A.y, B.y)} width={Math.abs(B.x - A.x)} height={Math.abs(B.y - A.y)} style={{ fill: "#2962ff", fillOpacity: 0.12, stroke: "#2962ff", strokeDasharray: "4 3" }} /> : null; })() : null;
  const cursorCss = tool ? "crosshair" : undefined;

  return (
    <>
      <svg ref={box} className="absolute inset-0 z-[5] h-full w-full select-none" style={{ pointerEvents: tool ? "all" : "none", cursor: cursorCss, touchAction: tool ? "none" : undefined }}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onDoubleClick={dbl}>
        <defs>
          <clipPath id="plot"><rect x={0} y={0} width={Math.max(0, W)} height={Math.max(0, H)} /></clipPath>
          <marker id="arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0L10,5L0,10z" style={{ fill: "context-stroke" }} /></marker>
          {Object.entries(COLOR).map(([k, v]) => (
            <marker key={k} id={`arr-${k}`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,0L10,5L0,10z" style={{ fill: v }} /></marker>
          ))}
        </defs>
        <g clipPath="url(#plot)">
          {!hidden && drawings.map((d) => shape(d))}
          {draftShape}
          {zoomBox}
          {draft?.kind === "measure" && draft.pts.length >= 2 && measureBox(draft.pts[0], draft.pts[draft.pts.length - 1], "dprange", "ruler-draft")}
          {ruler && measureBox(ruler.a, ruler.b, "dprange", "ruler")}
        </g>
      </svg>
      {planAt && sel && (
        <button type="button" className="absolute z-10 rounded-lg bg-amber-400 px-2.5 py-1 text-xs font-bold text-zinc-950 shadow"
          style={{ left: Math.min(planAt.x + 8, Math.max(0, W - 150)), top: Math.max(4, planAt.y + 14) }}
          onClick={() => { const s = positionStats(sel); onPlan!({ side: s.side, entry: s.entry, sl: s.sl, tp: s.tp }); }}>
          {t("Захиалга болгох", "Use as order")}
        </button>
      )}
      {edit && editAt && (
        <input autoFocus aria-label={t("Тэмдэглэл", "Note")} defaultValue={edit.text ?? ""} maxLength={120}
          className="absolute z-20 w-56 rounded-md border border-amber-400 bg-zinc-950 px-2 py-1 text-sm text-zinc-100"
          style={{ left: Math.min(Math.max(0, editAt.x - (edit.kind === "callout" ? 112 : 0)), Math.max(0, W - 230)), top: Math.max(0, editAt.y - 14) }}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === "Escape") (e.target as HTMLInputElement).blur(); }}
          onBlur={(e) => {
            const text = e.target.value.trim();
            setEditing(null);
            if (!text) setDrawings((ds) => ds.filter((d) => d.id !== edit.id));
            else update(edit.id, (d) => ({ ...d, text }));
          }} />
      )}
    </>
  );
}

/** Lets the style bar open the note editor of the selected text drawing. */
export const isTexty = (k: DrawKind) => TEXTY.has(k);
