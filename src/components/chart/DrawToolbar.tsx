"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ICONS, parseDrawings, type DrawKind, type Drawing } from "@/lib/chartDraw";
import type { T } from "@/lib/i18n";
import { useViewer } from "../PrefsProvider";
import type { Cursor, MagnetMode, Tool } from "./DrawingLayer";

/** The member's drawings: loaded once, saved a moment after each change. */
export function useDrawings() {
  const [drawings, setDrawings] = useState<Drawing[]>([]);
  const loaded = useRef(false);
  useEffect(() => {
    let alive = true;
    fetch("/api/drawings", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((j) => {
      if (!alive) return;
      if (j) setDrawings(parseDrawings(j.drawings));
      loaded.current = true;
    }).catch(() => { loaded.current = true; });
    return () => { alive = false; };
  }, []);
  useEffect(() => {
    if (!loaded.current) return;
    const id = window.setTimeout(() => {
      void fetch("/api/drawings", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ drawings }) }).catch(() => {});
    }, 700);
    return () => window.clearTimeout(id);
  }, [drawings]);
  return [drawings, setDrawings] as const;
}

/** Drawings with undo and redo: changes less than half a second apart (a drag) count as one step. */
export function useHistory(drawings: Drawing[], set: (f: (d: Drawing[]) => Drawing[]) => void) {
  const past = useRef<Drawing[][]>([]);
  const future = useRef<Drawing[][]>([]);
  const last = useRef(0);
  const cur = useRef(drawings);
  useEffect(() => { cur.current = drawings; }, [drawings]);
  const [, bump] = useState(0);
  const change = (f: (d: Drawing[]) => Drawing[]) => {
    const now = Date.now();
    if (now - last.current > 500) { past.current = [...past.current.slice(-49), cur.current]; future.current = []; bump((n) => n + 1); }
    last.current = now;
    set(f);
  };
  const undo = () => {
    const prev = past.current.pop();
    if (!prev) return;
    future.current.push(cur.current);
    last.current = 0;
    set(() => prev);
    bump((n) => n + 1);
  };
  const redo = () => {
    const next = future.current.pop();
    if (!next) return;
    past.current.push(cur.current);
    last.current = 0;
    set(() => next);
    bump((n) => n + 1);
  };
  return { change, undo, redo, canUndo: past.current.length > 0, canRedo: future.current.length > 0 };
}

const P: Record<string, string> = {
  cross: "M12 4v16M4 12h16",
  dot: "M12 11.2a.8.8 0 1 0 0 1.6.8.8 0 0 0 0-1.6M12 9v-5M12 15v5M9 12H4M15 12h5",
  arrow: "M6 3l12 9-5 1 3 6-2 1-3-6-4 3z",
  eraser: "M4 16l9-9 6 6-6 6H8zM9 11l6 6M8 19h12",
  trend: "M4 20 20 4M4 20a1.5 1.5 0 1 0 0-.01M20 4a1.5 1.5 0 1 0 0-.01",
  ray: "M4 18 21 7M4 18a1.5 1.5 0 1 0 0-.01",
  info: "M4 20 20 4M12 15h7v5h-7z",
  extended: "M2 22 22 2M8 16a1.5 1.5 0 1 0 0-.01M16 8a1.5 1.5 0 1 0 0-.01",
  angle: "M4 19 19 7M4 19h16M11 19a7 7 0 0 0-1.5-4.3",
  hline: "M3 12h18M7 12a1.5 1.5 0 1 0 0-.01",
  hray: "M8 12h13M8 12a1.5 1.5 0 1 0 0-.01",
  vline: "M12 3v18M12 8a1.5 1.5 0 1 0 0-.01",
  crossline: "M12 3v18M3 12h18",
  channel: "M3 15 15 3M9 21 21 9M6 18l12-12",
  regression: "M3 17 21 7M3 12 21 2M3 22 21 12",
  pitchfork: "M4 12h16M8 6l12-2M8 18l12 2M8 6v12",
  fib: "M4 5h16M4 9.5h16M4 13h16M4 16h16M4 19h16",
  fibext: "M3 19l5-9 4 5M12 15h9M12 10h9M12 5h9",
  fibtime: "M4 4v16M7 4v16M10 4v16M14 4v16M20 4v16",
  xabcd: "M3 18 7 6 11 14 16 4 21 16M3 18 11 14M11 14 21 16",
  abcd: "M3 18 9 6 14 13 21 3",
  hs: "M2 17 5 11 8 15 12 5 16 15 19 11 22 17M4 15h18",
  elliott: "M2 19 6 11 9 15 15 4 18 10 22 2",
  elliottabc: "M3 5 9 17 14 10 21 20",
  threedrives: "M2 19 5 13 7 16 11 9 13 12 17 4 20 8",
  long: "M4 4h16v8H4zM4 12h16v7H4zM8 8l4-3 4 3",
  short: "M4 4h16v7H4zM4 11h16v9H4zM8 16l4 3 4-3",
  prange: "M12 3v18M8 7l4-4 4 4M8 17l4 4 4-4M5 3h14M5 21h14",
  drange: "M3 12h18M7 8l-4 4 4 4M17 8l4 4-4 4M3 5v14M21 5v14",
  dprange: "M4 4h16v16H4zM12 7v10M7 12h10",
  brush: "M4 20c3 0 4-2 4-4s2-3 4-3M12 13l8-9M14 11l2 2",
  highlighter: "M5 19h14M7 16l8-11 3 3-8 11H7z",
  arrowline: "M4 20 19 5M12 5h7v7",
  arrowup: "M12 4l-6 7h4v8h4v-8h4z",
  arrowdown: "M12 20l-6-7h4V5h4v8h4z",
  rect: "M4 6h16v12H4z",
  circle: "M12 4a8 8 0 1 0 0 16 8 8 0 1 0 0-16",
  ellipse: "M12 6c5 0 9 2.7 9 6s-4 6-9 6-9-2.7-9-6 4-6 9-6",
  path: "M3 18 9 8 14 14 19 6M16 6h3v3",
  polyline: "M3 18 8 6 14 15 21 5",
  tri: "M12 4 21 19H3z",
  curve: "M3 19C6 4 17 4 21 19",
  text: "M5 6V5h14v1M12 5v14M9 19h6",
  callout: "M4 4h16v11H11l-5 5v-5H4z",
  pricelabel: "M3 12l5-6h13v12H8z",
  flag: "M5 21V4M5 4h12l-3 4 3 4H5",
  measure: "M3 17 17 3l4 4L7 21zM7 13l2 2M10 10l2 2M13 7l2 2",
  zoom: "M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14M15 15l6 6M10 7v6M7 10h6",
  magnet: "M6 4v7a6 6 0 0 0 12 0V4h-4v7a2 2 0 0 1-4 0V4zM6 8h4M14 8h4",
  keep: "M7 17 17 7M14 7h3v3M5 20h14",
  lock: "M7 11V8a5 5 0 0 1 10 0v3M5 11h14v10H5z",
  unlock: "M7 11V8a5 5 0 0 1 9.6-2M5 11h14v10H5z",
  eye: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6",
  eyeoff: "M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6 0 10 7 10 7a17 17 0 0 1-3 3.6M6.6 6.6C3.8 8.4 2 12 2 12s4 7 10 7a9.6 9.6 0 0 0 5.4-1.6",
  trash: "M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12",
};
const KIND_ICON: Partial<Record<DrawKind, string>> = { cross: "crossline", arrow: "arrowline" };
export const iconPath = (k: string) => P[KIND_ICON[k as DrawKind] ?? k] ?? P.trend;
export function Icon({ d, className = "h-[18px] w-[18px]" }: { d: string; className?: string }) {
  return <svg aria-hidden viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>;
}

export function toolName(k: Tool, t: T): string {
  const n: Record<Tool, string> = {
    trend: "Trend line", ray: "Ray", info: "Info line", extended: t("Сунасан шугам", "Extended line"), angle: "Trend angle",
    hline: t("Хэвтээ шугам", "Horizontal line"), hray: t("Хэвтээ ray", "Horizontal ray"), vline: t("Босоо шугам", "Vertical line"), cross: "Cross line",
    channel: "Parallel channel", regression: "Regression trend", pitchfork: "Pitchfork",
    fib: "Fib retracement", fibext: "Trend-based fib extension", fibtime: "Fib time zone",
    xabcd: "XABCD pattern", abcd: "ABCD pattern", hs: "Head and shoulders", threedrives: "Three drives", elliott: "Elliott impulse wave (12345)", elliottabc: "Elliott correction wave (ABC)",
    long: t("Long position (BUY төлөвлөгөө)", "Long position (BUY plan)"), short: t("Short position (SELL төлөвлөгөө)", "Short position (SELL plan)"),
    prange: "Price range", drange: "Date range", dprange: "Date and price range",
    brush: "Brush", highlighter: "Highlighter", arrow: t("Сум", "Arrow"), arrowup: "Arrow mark up", arrowdown: "Arrow mark down",
    rect: t("Тэгш өнцөгт (бүс)", "Rectangle (zone)"), circle: t("Тойрог", "Circle"), ellipse: t("Эллипс", "Ellipse"), path: "Path", polyline: "Polyline", tri: t("Гурвалжин", "Triangle"), curve: t("Муруй", "Curve"),
    text: t("Текст", "Text"), callout: "Callout", pricelabel: "Price label", flag: "Flag mark", icon: t("Дүрс", "Icon"),
    measure: t("Хэмжих (ruler)", "Measure"), zoom: t("Томруулах (хүрээ татах)", "Zoom in (drag a box)"),
  };
  return n[k];
}
const cursorName = (c: Cursor, t: T) => ({ cross: t("Загалмай", "Cross"), dot: t("Цэг", "Dot"), arrow: t("Сум", "Arrow"), eraser: t("Баллуур", "Eraser") }[c]);

type Group = { id: string; title: (t: T) => string; items: (Tool | "|")[] };
const GROUPS: Group[] = [
  { id: "lines", title: (t) => t("Шугамууд", "Lines"), items: ["trend", "ray", "info", "extended", "angle", "|", "hline", "hray", "vline", "cross", "|", "channel", "regression", "pitchfork"] },
  { id: "fib", title: () => "Fibonacci", items: ["fib", "fibext", "fibtime"] },
  { id: "patterns", title: (t) => t("Хэв загвар", "Patterns"), items: ["xabcd", "abcd", "hs", "threedrives", "|", "elliott", "elliottabc"] },
  { id: "forecast", title: (t) => t("Төлөвлөгөө, хэмжээ", "Positions and ranges"), items: ["long", "short", "|", "prange", "drange", "dprange"] },
  { id: "shapes", title: (t) => t("Бийр, дүрс", "Brushes and shapes"), items: ["brush", "highlighter", "|", "arrow", "arrowup", "arrowdown", "|", "rect", "circle", "ellipse", "tri", "path", "polyline", "curve"] },
  { id: "text", title: (t) => t("Текст", "Text"), items: ["text", "callout", "pricelabel", "flag"] },
];

/** A menu that opens beside its button (as a sheet from the bottom on a phone), drawn over everything. */
function Flyout({ anchor, onClose, title, children }: { anchor: HTMLElement; onClose: () => void; title: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number; phone: boolean } | null>(null);
  useLayoutEffect(() => {
    const r = anchor.getBoundingClientRect();
    const phone = window.innerWidth < 640;
    const top = Math.max(8, Math.min(r.top, window.innerHeight - 420));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- placed once it is measured
    setPos({ left: r.right + 6, top, phone });
  }, [anchor]);
  useEffect(() => {
    const away = (e: PointerEvent) => { if (ref.current && !ref.current.contains(e.target as Node) && !anchor.contains(e.target as Node)) onClose(); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("pointerdown", away, true);
    window.addEventListener("keydown", key);
    return () => { window.removeEventListener("pointerdown", away, true); window.removeEventListener("keydown", key); };
  }, [anchor, onClose]);
  if (!pos) return null;
  const box = pos.phone
    ? "fixed inset-x-0 bottom-0 max-h-[65dvh] rounded-t-2xl pb-[max(0.75rem,env(safe-area-inset-bottom))]"
    : "fixed max-h-[70vh] w-64 rounded-xl";
  return createPortal(
    <div ref={ref} role="menu" aria-label={title} className={`${box} z-[90] overflow-y-auto border border-zinc-700 bg-zinc-900 p-1.5 shadow-2xl`}
      style={pos.phone ? undefined : { left: pos.left, top: pos.top }}>
      <p className="px-2.5 pb-1 pt-1.5 text-[11px] font-semibold text-zinc-500">{title}</p>
      {children}
    </div>,
    document.fullscreenElement ?? document.body,
  );
}

/**
 * The drawing tools down the side of the chart (across the top on a phone), grouped as TradingView groups them:
 * each group button keeps the tool last used from it, and its arrow opens the whole group.
 */
export function DrawToolbar({ tool, setTool, cursor, setCursor, magnetMode, setMagnet, keep, setKeep, locked, setLocked, hidden, setHidden, icon, setIcon, onClear, count }: {
  tool: Tool | null; setTool: (k: Tool | null) => void; cursor: Cursor; setCursor: (c: Cursor) => void;
  magnetMode: MagnetMode; setMagnet: (m: MagnetMode) => void; keep: boolean; setKeep: (b: boolean) => void;
  locked: boolean; setLocked: (b: boolean) => void; hidden: boolean; setHidden: (b: boolean) => void;
  icon: string; setIcon: (s: string) => void; onClear: () => void; count: number;
}) {
  const { t } = useViewer();
  const [open, setOpen] = useState<{ id: string; el: HTMLElement } | null>(null);
  const [last, setLast] = useState<Record<string, Tool>>({});
  const [sure, setSure] = useState(false);
  const btn = (on: boolean) => `relative flex h-9 w-9 shrink-0 items-center justify-center rounded-md transition-colors ${on ? "bg-sky-500/20 text-sky-300" : "text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"}`;
  const row = (on: boolean) => `flex min-h-10 w-full items-center gap-3 rounded-lg px-2.5 text-left text-sm ${on ? "bg-sky-500/15 text-sky-200" : "text-zinc-200 hover:bg-zinc-800"}`;
  const close = () => setOpen(null);
  const toggle = (id: string) => (e: React.MouseEvent<HTMLElement>) => {
    const el = (e.currentTarget.closest("[data-group]") as HTMLElement) ?? e.currentTarget;
    setOpen((o) => (o?.id === id ? null : { id, el }));
  };
  const caret = (id: string) => (
    <button type="button" onClick={toggle(id)} aria-label={t("Бусад хэрэгсэл", "More tools")} aria-expanded={open?.id === id}
      className="absolute -right-0.5 bottom-0 flex h-4 w-3.5 items-end justify-end text-zinc-500 hover:text-zinc-100">
      <svg aria-hidden viewBox="0 0 8 8" className="h-2 w-2"><path d="M8 2v6H2z" fill="currentColor" /></svg>
    </button>
  );
  const pick = (gid: string, k: Tool) => { setLast((l) => ({ ...l, [gid]: k })); setTool(tool === k ? null : k); close(); };
  const sep = <span aria-hidden className="mx-1 w-px shrink-0 self-stretch bg-zinc-800 sm:mx-1 sm:my-1 sm:h-px sm:w-auto sm:self-auto" />;

  return (
    <div role="toolbar" aria-label={t("Зурах хэрэгсэл", "Drawing tools")} className="flex shrink-0 items-center gap-0.5 overflow-x-auto border-zinc-800 p-1 [scrollbar-width:none] sm:flex-col sm:items-stretch sm:overflow-visible sm:border-r">
      {/* Cursors */}
      <div data-group className="relative shrink-0">
        <button type="button" className={btn(tool === null)} onClick={() => setTool(null)} title={cursorName(cursor, t)} aria-label={cursorName(cursor, t)} aria-pressed={tool === null}><Icon d={P[cursor]} /></button>
        {caret("cursor")}
      </div>
      {open?.id === "cursor" && (
        <Flyout anchor={open.el} onClose={close} title={t("Курсор", "Cursors")}>
          {(["cross", "dot", "arrow", "eraser"] as Cursor[]).map((c) => (
            <button key={c} type="button" role="menuitemradio" aria-checked={cursor === c} className={row(cursor === c)} onClick={() => { setCursor(c); setTool(null); close(); }}><Icon d={P[c]} />{cursorName(c, t)}</button>
          ))}
        </Flyout>
      )}
      {GROUPS.map((g) => {
        const current = (last[g.id] && g.items.includes(last[g.id]) ? last[g.id] : g.items[0]) as Tool;
        const active = tool !== null && g.items.includes(tool);
        const shown = active ? tool! : current;
        return (
          <div key={g.id} data-group className="relative shrink-0">
            <button type="button" className={btn(active)} onClick={() => pick(g.id, shown)} title={toolName(shown, t)} aria-label={toolName(shown, t)} aria-pressed={active}><Icon d={iconPath(shown)} /></button>
            {caret(g.id)}
            {open?.id === g.id && (
              <Flyout anchor={open.el} onClose={close} title={g.title(t)}>
                {g.items.map((k, i) => k === "|"
                  ? <hr key={i} className="my-1 border-zinc-800" />
                  : <button key={k} type="button" role="menuitemradio" aria-checked={tool === k} className={row(tool === k)} onClick={() => pick(g.id, k)}><Icon d={iconPath(k)} />{toolName(k, t)}</button>)}
              </Flyout>
            )}
          </div>
        );
      })}
      {/* Icons */}
      <div data-group className="relative shrink-0">
        <button type="button" className={btn(tool === "icon")} onClick={() => setTool(tool === "icon" ? null : "icon")} title={toolName("icon", t)} aria-label={toolName("icon", t)} aria-pressed={tool === "icon"}><span className="text-base leading-none">{icon}</span></button>
        {caret("icons")}
        {open?.id === "icons" && (
          <Flyout anchor={open.el} onClose={close} title={t("Дүрс тавих", "Place an icon")}>
            <div className="grid grid-cols-5 gap-1 p-1">
              {ICONS.map((e) => <button key={e} type="button" className={`flex h-11 items-center justify-center rounded-lg text-xl ${icon === e ? "bg-sky-500/20" : "hover:bg-zinc-800"}`} onClick={() => { setIcon(e); setTool("icon"); close(); }} aria-label={e}>{e}</button>)}
            </div>
          </Flyout>
        )}
      </div>
      {sep}
      <button type="button" className={btn(tool === "measure")} onClick={() => setTool(tool === "measure" ? null : "measure")} title={toolName("measure", t)} aria-label={toolName("measure", t)} aria-pressed={tool === "measure"}><Icon d={P.measure} /></button>
      <button type="button" className={btn(tool === "zoom")} onClick={() => setTool(tool === "zoom" ? null : "zoom")} title={toolName("zoom", t)} aria-label={toolName("zoom", t)} aria-pressed={tool === "zoom"}><Icon d={P.zoom} /></button>
      {sep}
      <div data-group className="relative shrink-0">
        <button type="button" className={btn(magnetMode !== "off")} onClick={() => setMagnet(magnetMode === "off" ? "weak" : "off")} aria-pressed={magnetMode !== "off"}
          title={t("Magnet: лааны high/low/open/close руу наалдана", "Magnet: snaps to the candle's high, low, open or close")} aria-label="Magnet">
          <Icon d={P.magnet} />{magnetMode === "strong" && <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-sky-400" />}
        </button>
        {caret("magnet")}
        {open?.id === "magnet" && (
          <Flyout anchor={open.el} onClose={close} title="Magnet">
            {([["off", t("Унтраах", "Off")], ["weak", t("Сул magnet (ойртвол наалдана)", "Weak magnet (snaps when near)")], ["strong", t("Хүчтэй magnet (үргэлж наалдана)", "Strong magnet (always snaps)")]] as [MagnetMode, string][]).map(([m, name]) => (
              <button key={m} type="button" role="menuitemradio" aria-checked={magnetMode === m} className={row(magnetMode === m)} onClick={() => { setMagnet(m); close(); }}><Icon d={P.magnet} />{name}</button>
            ))}
          </Flyout>
        )}
      </div>
      <button type="button" className={btn(keep)} onClick={() => setKeep(!keep)} aria-pressed={keep} title={t("Зурах горимд үлдэх (нэг хэрэгслээр олон удаа зурах)", "Keep drawing (use a tool again and again)")} aria-label={t("Зурах горимд үлдэх", "Keep drawing")}><Icon d={P.keep} /></button>
      <button type="button" className={btn(locked)} onClick={() => setLocked(!locked)} aria-pressed={locked} title={t("Бүх зургийг түгжих", "Lock all drawings")} aria-label={t("Бүх зургийг түгжих", "Lock all drawings")}><Icon d={locked ? P.lock : P.unlock} /></button>
      <button type="button" className={btn(hidden)} onClick={() => setHidden(!hidden)} aria-pressed={hidden} title={t("Бүх зургийг нуух", "Hide all drawings")} aria-label={t("Бүх зургийг нуух", "Hide all drawings")}><Icon d={hidden ? P.eyeoff : P.eye} /></button>
      <button type="button" className={`${btn(sure)} ${sure ? "text-red-300" : ""}`} disabled={count === 0}
        onClick={() => { if (sure) { onClear(); setSure(false); } else { setSure(true); window.setTimeout(() => setSure(false), 3000); } }}
        title={sure ? t("Дахин дарвал бүгд устна", "Press again to remove all") : t("Бүх зургийг арилгах", "Remove all drawings")} aria-label={t("Бүх зургийг арилгах", "Remove all drawings")}>
        {sure ? <span className="text-[10px] font-bold">OK?</span> : <span className={count ? "" : "opacity-30"}><Icon d={P.trash} /></span>}
      </button>
    </div>
  );
}
