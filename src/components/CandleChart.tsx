"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  createChart, createSeriesMarkers, AreaSeries, BarSeries, CandlestickSeries, HistogramSeries, LineSeries, CrosshairMode,
  type IChartApi, type ISeriesApi, type IPriceLine, type ISeriesMarkersPluginApi, type SeriesMarker, type SeriesType, type Time, type UTCTimestamp, type LogicalRange,
} from "lightweight-charts";
import { ema } from "@/lib/analysis/indicators";
import type { Levels } from "@/lib/snapshot";
import { useViewer } from "./PrefsProvider";
import { zoneShiftMs } from "@/lib/time";
import { useQuote } from "@/lib/liveClient";
import { barClosedSince, mergeRows, withLive, type Quote } from "@/lib/liveBar";
import { CHART_TFS, CHART_TF_LABEL, CHART_TF_MS, snapToBars, type ChartTf } from "@/lib/chartTf";
import { CHART_TYPES, INDICATORS, atrLine, bollinger, heikinAshi, isChartType, macd, parseIndicators, rsi, sma, stochastic, type ChartType, type IndicatorId } from "@/lib/chartIndicators";
import type { BotChartData } from "@/lib/botChart";
import { LiveBadge } from "./LiveQuote";
import { FullscreenButton, FullscreenExit, useFullscreen } from "./useFullscreen";
import { DrawingLayer, type Cursor, type MagnetMode, type Plan, type Style, type Tool } from "./chart/DrawingLayer";
import { DrawToolbar, Icon, useDrawings, useHistory } from "./chart/DrawToolbar";
import { DrawStyleBar } from "./chart/DrawStyleBar";
import { Popover, menuRow } from "./chart/Popover";
import { TradeLines, type TradeOverlay } from "./chart/TradeLines";
import { ICONS, type Drawing } from "@/lib/chartDraw";
import { signedUsd } from "@/lib/format";

type Row = { time: number; open: number; high: number; low: number; close: number };
const TF_KEY = "xau.chart.tf", TYPE_KEY = "xau.chart.type", IND_KEY = "xau.chart.ind";
const px = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Changes whenever the page switches between dark and light, so the canvas can be redrawn in the new colours. */
function useThemeTick(): number {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const bump = () => setTick((n) => n + 1);
    const seen = new MutationObserver(bump);
    seen.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    const device = window.matchMedia("(prefers-color-scheme: light)");
    device.addEventListener("change", bump);
    return () => { seen.disconnect(); device.removeEventListener("change", bump); };
  }, []);
  return tick;
}

type Ind = { id: IndicatorId; series: ISeriesApi<"Line" | "Histogram">[] };
type Drawn = {
  chart: IChartApi; series: ISeriesApi<SeriesType>; type: ChartType; inds: Ind[]; markers: ISeriesMarkersPluginApi<Time>;
  rows: Row[]; tf: ChartTf; at: (ms: number) => UTCTimestamp; colors: { up: string; down: string; muted: string };
  byTime: Map<number, Row>; syncing: boolean;
};

/** The main series' points for its type. */
function mainData(d: Drawn, rows: Row[]) {
  if (d.type === "line" || d.type === "area") return rows.map((k) => ({ time: d.at(k.time), value: k.close }));
  const src = d.type === "heikin" ? heikinAshi(rows) : rows;
  return src.map((k) => ({ time: d.at(k.time), open: k.open, high: k.high, low: k.low, close: k.close }));
}
const line = (d: Drawn, rows: Row[], values: number[]) => rows.map((k, i) => ({ time: d.at(k.time), value: values[i] })).filter((p) => Number.isFinite(p.value));

/** Puts `rows` on the drawn chart: the bars, every indicator and the crosshair lookup. */
function paint(d: Drawn, rows: Row[]) {
  d.rows = rows;
  d.series.setData(mainData(d, rows));
  paintIndicators(d);
  d.byTime = new Map(rows.map((k) => [d.at(k.time) as number, k]));
}
function paintIndicators(d: Drawn) {
  const rows = d.rows, closes = rows.map((k) => k.close);
  for (const ind of d.inds) {
    const s = ind.series;
    switch (ind.id) {
      case "ema20": case "ema50": case "ema200": s[0].setData(line(d, rows, ema(closes, Number(ind.id.slice(3))))); break;
      case "sma20": case "sma50": s[0].setData(line(d, rows, sma(closes, Number(ind.id.slice(3))))); break;
      case "bb": { const b = bollinger(closes); s[0].setData(line(d, rows, b.upper)); s[1].setData(line(d, rows, b.mid)); s[2].setData(line(d, rows, b.lower)); break; }
      case "rsi": s[0].setData(line(d, rows, rsi(closes, 14))); break;
      case "macd": {
        const m = macd(closes);
        s[0].setData(rows.map((k, i) => ({ time: d.at(k.time), value: m.hist[i], color: m.hist[i] >= 0 ? d.colors.up : d.colors.down })).filter((p) => Number.isFinite(p.value)));
        s[1].setData(line(d, rows, m.line)); s[2].setData(line(d, rows, m.signal)); break;
      }
      case "stoch": { const st = stochastic(rows); s[0].setData(line(d, rows, st.k)); s[1].setData(line(d, rows, st.d)); break; }
      case "atr": s[0].setData(line(d, rows, atrLine(rows))); break;
    }
  }
}

/**
 * Fetches the stored bars again and puts them on the chart: they replace the bars the page built from the prices it
 * saw, and fill every bar it never saw. `current` says whether this chart is still on screen. When the bar that has
 * just closed is not stored yet, it looks again shortly.
 */
async function resyncBars(d: Drawn, current: () => boolean, quote: () => Quote | null, done: (rows: Row[]) => void): Promise<void> {
  if (d.syncing) return;
  d.syncing = true;
  try {
    const r = await fetch(`/api/candles?tf=${d.tf}&limit=600`, { cache: "no-store" });
    if (!r.ok || !current()) return;
    const { candles }: { candles: Row[] } = await r.json();
    if (!current() || !candles.length) return;
    const q = quote();
    const merged = mergeRows(candles, d.rows);
    const rows = q?.live ? withLive(merged, d.tf, q.price, q.at) : merged;
    paint(d, rows);
    done(rows);
    if (q && candles[candles.length - 1].time + 2 * CHART_TF_MS[d.tf] <= q.at) {
      window.setTimeout(() => { if (current()) void resyncBars(d, current, quote, done); }, 15_000);
    }
  } catch { /* offline: the next price tries again */ } finally {
    d.syncing = false;
  }
}

/** A pending order (or any other price to mark) drawn as a dashed line. */
export type ChartLine = { price: number; title: string; tone: "up" | "down" | "muted" };
const NO_LINES: ChartLine[] = [];

/** The quick ranges under the chart: a span of time and the timeframe that shows it. */
const RANGES: { id: string; tf: ChartTf; ms: number }[] = [
  { id: "1D", tf: "5min", ms: 864e5 }, { id: "5D", tf: "15min", ms: 5 * 864e5 }, { id: "1M", tf: "1h", ms: 30 * 864e5 },
  { id: "3M", tf: "4h", ms: 91 * 864e5 }, { id: "6M", tf: "1day", ms: 182 * 864e5 }, { id: "1Y", tf: "1day", ms: 365 * 864e5 }, { id: "5Y", tf: "1week", ms: 5 * 365 * 864e5 },
];
const TYPE_ICON: Record<ChartType, string> = {
  candles: "M7 4v3M7 17v3M17 3v4M17 15v6M5 7h4v10H5zM15 7h4v8h-4z",
  hollow: "M7 4v3M7 17v3M17 3v4M17 15v6M5 7h4v10H5zM15 7h4v8h-4z",
  bars: "M7 4v16M4 8h3M7 15h3M17 4v16M14 12h3M17 7h3",
  line: "M3 17l5-6 4 3 4-7 5 5",
  area: "M3 17l5-6 4 3 4-7 5 5v8H3z",
  heikin: "M7 3v18M17 3v18M5 6h4v9H5zM15 9h4v9h-4z",
};

/**
 * The live gold chart, M1 to W1, with TradingView's tools: chart types, indicators, drawings, undo and redo, quick
 * ranges, scale modes and a snapshot. Draws the robot's own trades on it (an arrow where it entered, a dot where it
 * closed, coloured by the result) and its open positions with their stop and target. `focus` scrolls to a moment.
 * With `trade` (Demo trade) the member's positions and orders sit on it as lines that can be dragged and closed.
 */
export function CandleChart({ levels, bot, focus, owner = "bot", lines: extra = NO_LINES, onPickPrice, onPlan, fs: outer, trade, height, bare = false }: {
  levels: Levels | null; bot: BotChartData | null; focus?: { at: number; n: number } | null;
  /** Whose trades `bot` holds: the MT5 robot's, or the member's own demo trades. */
  owner?: "bot" | "demo";
  lines?: ChartLine[];
  /** Called with the price under a click on the chart (the demo order ticket takes it as the order's price). */
  onPickPrice?: (price: number) => void;
  /** A long/short plan drawn on the chart, sent to the order ticket (Demo trade). */
  onPlan?: (plan: Plan) => void;
  /** Full screen run by the page (Demo trade fills the screen with the whole terminal); without it the chart fills it alone. */
  fs?: { full: boolean; toggle: () => void };
  /** The member's demo positions and orders, drawn as lines to drag (stop, target, order price) and close. */
  trade?: TradeOverlay;
  /** The chart area's height classes, in place of the default. */
  height?: string;
  /** No card around it: the page frames it (Demo trade). */
  bare?: boolean;
}) {
  const { ref: ownRef, full: ownFull, toggle: ownToggle, boxClass: ownBox } = useFullscreen<HTMLDivElement>();
  const fs = outer ?? { full: ownFull, toggle: ownToggle };
  const { t, zone, timeZone } = useViewer();
  const themeTick = useThemeTick();
  const ref = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [tf, setTf] = useState<ChartTf>("1h");
  const [type, setType] = useState<ChartType>("candles");
  const [inds, setInds] = useState<IndicatorId[]>(() => parseIndicators(null));
  const [status, setStatus] = useState<"loading" | "empty" | "error" | "ok">("loading");
  const [drawnAt, setDrawnAt] = useState(0); // bumps when a chart is ready, so the overlays redraw on it
  const [show, setShow] = useState({ levels: true, trades: true });
  const [hover, setHover] = useState<Row | null>(null);
  const [lastBar, setLastBar] = useState<Row | null>(null);
  const [scale, setScale] = useState<{ mode: 0 | 1 | 2; auto: boolean }>({ mode: 0, auto: true });
  const [menu, setMenu] = useState<{ id: "tf" | "type" | "ind"; el: HTMLElement } | null>(null);
  const quote = useQuote();
  const drawn = useRef<Drawn | null>(null);
  const lines = useRef<IPriceLine[]>([]);
  const ranges = useRef<Partial<Record<ChartTf, LogicalRange>>>({});
  const fitSpan = useRef<number | null>(null);

  // Drawings, their tools and their history.
  const [drawingsRaw, setDrawingsRaw] = useDrawings();
  const hist = useHistory(drawingsRaw, setDrawingsRaw);
  const drawings = drawingsRaw, setDrawings = hist.change;
  const [tool, setToolState] = useState<Tool | null>(null);
  const [cursor, setCursor] = useState<Cursor>("cross");
  const [selected, setSelected] = useState<string | null>(null);
  const [magnetMode, setMagnet] = useState<MagnetMode>("weak");
  const [keep, setKeep] = useState(false);
  const [locked, setLocked] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [style, setStyle] = useState<Style>({ color: "amber", w: 2, icon: ICONS[0] });
  const [editNonce, setEditNonce] = useState<{ id: string; n: number } | null>(null);
  const setTool = useCallback((k: Tool | null) => { setToolState(k); if (k) setSelected(null); }, []);

  const getHandle = useCallback(() => {
    const d = drawn.current;
    return d ? { chart: d.chart, series: d.series, rows: d.rows, step: CHART_TF_MS[d.tf] } : null;
  }, []);
  const pickRef = useRef(onPickPrice);
  useEffect(() => { pickRef.current = onPickPrice; }, [onPickPrice]);
  const toolRef = useRef(tool);
  useEffect(() => { toolRef.current = tool; }, [tool]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(TF_KEY);
      /* eslint-disable react-hooks/set-state-in-effect -- read once after mount: storage is not there during server render */
      if (saved && (CHART_TFS as readonly string[]).includes(saved)) setTf(saved as ChartTf);
      const ty = localStorage.getItem(TYPE_KEY);
      if (isChartType(ty)) setType(ty);
      const ind = localStorage.getItem(IND_KEY);
      if (ind) setInds(parseIndicators(ind));
      /* eslint-enable react-hooks/set-state-in-effect */
    } catch { /* storage unavailable */ }
  }, []);
  const save = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* storage unavailable */ } };
  const pick = (next: ChartTf) => { setTf(next); save(TF_KEY, next); };
  const pickType = (next: ChartType) => { setType(next); save(TYPE_KEY, next); };
  const toggleInd = (id: IndicatorId) => setInds((xs) => { const n = xs.includes(id) ? xs.filter((x) => x !== id) : [...xs, id]; save(IND_KEY, JSON.stringify(n)); return n; });
  const indKey = INDICATORS.filter((x) => inds.includes(x.id)).map((x) => x.id).join(",");

  // The chart itself: rebuilt for a new timeframe, chart type, set of indicators, time zone or theme.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let cancelled = false;
    const css = getComputedStyle(document.documentElement);
    const c = (name: string) => css.getPropertyValue(name).trim();
    const up = c("--color-emerald-500"), down = c("--color-red-500"), muted = c("--color-zinc-400"), edge = c("--color-zinc-800");
    const cross = { color: c("--color-zinc-600"), labelBackgroundColor: c("--color-zinc-700") };
    const chart = createChart(el, {
      autoSize: true,
      layout: { background: { color: "transparent" }, textColor: muted, fontFamily: c("--font-sans") || "system-ui, sans-serif", attributionLogo: false, panes: { separatorColor: edge } },
      grid: { vertLines: { color: c("--chart-grid") }, horzLines: { color: c("--chart-grid") } },
      crosshair: { vertLine: cross, horzLine: cross },
      timeScale: { timeVisible: true, secondsVisible: false, borderColor: edge, rightOffset: 6 },
      rightPriceScale: { borderColor: edge, scaleMargins: { top: 0.08, bottom: 0.08 } },
    });
    setStatus("loading");
    setHover(null);
    setLastBar(null);
    fetch(`/api/candles?tf=${tf}&limit=600`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then(({ candles }: { candles: Row[] }) => {
        if (cancelled) return;
        if (candles.length === 0) return setStatus("empty");
        const at = (ms: number) => Math.floor((ms + zoneShiftMs(new Date(ms), timeZone)) / 1000) as UTCTimestamp; // the axis shows the viewer's clock
        const priceLineColor = c("--color-amber-400");
        const series: ISeriesApi<SeriesType> =
          type === "bars" ? chart.addSeries(BarSeries, { upColor: up, downColor: down, priceLineColor, thinBars: false })
          : type === "line" ? chart.addSeries(LineSeries, { color: c("--color-sky-400"), lineWidth: 2, priceLineColor })
          : type === "area" ? chart.addSeries(AreaSeries, { lineColor: c("--color-sky-400"), topColor: "rgba(56,189,248,0.28)", bottomColor: "rgba(56,189,248,0.02)", lineWidth: 2, priceLineColor })
          : type === "hollow" ? chart.addSeries(CandlestickSeries, { upColor: "rgba(0,0,0,0)", downColor: down, borderVisible: true, borderUpColor: up, borderDownColor: down, wickUpColor: up, wickDownColor: down, priceLineColor })
          : chart.addSeries(CandlestickSeries, { upColor: up, downColor: down, borderVisible: false, wickUpColor: up, wickDownColor: down, priceLineColor });
        const lineOpts = (color: string, width: 1 | 2 = 1) => ({ color, lineWidth: width, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false });
        const COLORS: Record<string, string> = { ema20: c("--color-amber-400"), ema50: c("--chart-ema50"), ema200: c("--chart-ema200"), sma20: "#f472b6", sma50: "#22d3ee", bb: "#60a5fa" };
        let pane = 0;
        const list: Ind[] = INDICATORS.filter((x) => inds.includes(x.id)).map((x) => {
          const where = x.pane ? ++pane : 0;
          const add = (color: string, w: 1 | 2 = 1, last = x.pane) => chart.addSeries(LineSeries, { ...lineOpts(color, w), lastValueVisible: last }, where);
          switch (x.id) {
            case "bb": return { id: x.id, series: [add(COLORS.bb), add("#f59e0b"), add(COLORS.bb)] };
            case "rsi": {
              const s = add("#a78bfa", 2);
              for (const v of [70, 30]) s.createPriceLine({ price: v, color: muted, lineWidth: 1, lineStyle: 2, axisLabelVisible: true, title: "" });
              return { id: x.id, series: [s] };
            }
            case "macd": return { id: x.id, series: [chart.addSeries(HistogramSeries, { priceLineVisible: false, lastValueVisible: false }, where), add("#38bdf8", 1, true), add("#fb923c", 1, true)] };
            case "stoch": {
              const k = add("#38bdf8", 1, true);
              for (const v of [80, 20]) k.createPriceLine({ price: v, color: muted, lineWidth: 1, lineStyle: 2, axisLabelVisible: true, title: "" });
              return { id: x.id, series: [k, add("#fb923c", 1, true)] };
            }
            case "atr": return { id: x.id, series: [add("#f87171", 2)] };
            default: return { id: x.id, series: [add(COLORS[x.id] ?? muted)] };
          }
        });
        // Panes under the chart take a quarter of its height each, at most.
        try { chart.panes().forEach((p, i) => { if (i > 0) p.setHeight(Math.max(70, Math.round(el.clientHeight * 0.2))); }); } catch { /* an older chart */ }
        const markers = createSeriesMarkers(series, []);
        const d: Drawn = { chart, series, type, inds: list, markers, rows: candles, tf, at, colors: { up, down, muted }, byTime: new Map(), syncing: false };
        paint(d, candles);
        const savedRange = ranges.current[tf];
        if (fitSpan.current !== null) {
          const from = candles[candles.length - 1].time - fitSpan.current;
          const i = Math.max(0, candles.findIndex((k) => k.time >= from));
          chart.timeScale().setVisibleLogicalRange({ from: i, to: candles.length + 4 });
          fitSpan.current = null;
        } else if (savedRange) chart.timeScale().setVisibleLogicalRange(savedRange);
        else {
          // About one bar per 9 px (60 on a phone, 120 on a laptop), not all 600: older ones are a scroll away.
          const visible = Math.max(40, Math.min(160, Math.round(el.clientWidth / 9)));
          chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, candles.length - visible), to: candles.length + 6 });
        }
        chart.timeScale().subscribeVisibleLogicalRangeChange((r) => { if (r) ranges.current[tf] = r; });
        chart.subscribeCrosshairMove((p) => {
          const k = p.time === undefined ? null : d.byTime.get(p.time as number) ?? null;
          setHover(k);
        });
        chart.subscribeClick((p) => {
          if (!p.point || !pickRef.current || toolRef.current) return;
          const price = series.coordinateToPrice(p.point.y);
          if (price !== null && Number.isFinite(price)) pickRef.current(Math.round(price * 100) / 100);
        });
        drawn.current = d;
        setLastBar(candles[candles.length - 1]);
        lines.current = [];
        setStatus("ok");
        setDrawnAt((n) => n + 1);
      })
      .catch(() => !cancelled && setStatus("error"));
    return () => { cancelled = true; drawn.current = null; chart.remove(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `inds` enters through its key
  }, [tf, type, indKey, timeZone, themeTick]);

  // The price scale: normal, logarithmic or percent, and whether it fits itself to the bars.
  useEffect(() => {
    const d = drawn.current;
    if (!d) return;
    try { d.chart.priceScale("right").applyOptions({ mode: scale.mode, autoScale: scale.auto }); } catch { /* the chart is being rebuilt */ }
  }, [scale, drawnAt]);

  // The cursor: a cross, a dot, or none (arrow and eraser).
  useEffect(() => {
    const d = drawn.current;
    if (!d) return;
    const lines = cursor === "cross";
    d.chart.applyOptions({ crosshair: { mode: cursor === "arrow" || cursor === "eraser" ? CrosshairMode.Hidden : CrosshairMode.Normal, vertLine: { visible: lines, labelVisible: true }, horzLine: { visible: lines, labelVisible: true } } });
  }, [cursor, drawnAt]);

  const hasTrade = !!trade;
  // Overlays on the drawn chart: today's levels, the robot's trades and open positions.
  useEffect(() => {
    const d = drawn.current;
    if (!d) return;
    for (const l of lines.current) d.series.removePriceLine(l);
    lines.current = [];
    const add = (o: Parameters<typeof d.series.createPriceLine>[0]) => lines.current.push(d.series.createPriceLine(o));
    if (levels && show.levels) {
      for (const [title, price, color] of [["R1", levels.r1, d.colors.down], ["Pivot", levels.p, d.colors.muted], ["S1", levels.s1, d.colors.up]] as const) {
        add({ price, title, color, lineWidth: 1, lineStyle: 2, axisLabelVisible: true });
      }
    }
    const marks: SeriesMarker<Time>[] = [];
    if (bot && show.trades) {
      const opens = d.rows.map((r) => r.time);
      const step = CHART_TF_MS[d.tf];
      const exits = new Map<number, { pnl: number; n: number; price: number }>();
      const entries = new Map<string, { n: number; price: number; side: "BUY" | "SELL"; bar: number }>();
      for (const tr of bot.trades) {
        const xb = snapToBars(Date.parse(tr.closedAt), opens, step);
        if (xb !== null) { const e = exits.get(xb) ?? { pnl: 0, n: 0, price: tr.closePrice }; e.pnl += tr.profit; e.n++; exits.set(xb, e); }
        const eb = tr.openedAt ? snapToBars(Date.parse(tr.openedAt), opens, step) : null;
        if (eb !== null) { const k = `${eb}|${tr.side}`; const e = entries.get(k) ?? { n: 0, price: tr.openPrice, side: tr.side, bar: eb }; e.n++; entries.set(k, e); }
      }
      for (const e of entries.values()) {
        const buy = e.side === "BUY";
        marks.push({ time: d.at(e.bar), position: buy ? "atPriceBottom" : "atPriceTop", price: e.price, shape: buy ? "arrowUp" : "arrowDown", color: buy ? d.colors.up : d.colors.down, text: e.n > 1 ? `×${e.n}` : "", size: 1 });
      }
      for (const [bar, e] of exits) {
        marks.push({ time: d.at(bar), position: "atPriceMiddle", price: e.price, shape: "circle", color: e.pnl >= 0 ? d.colors.up : d.colors.down, text: e.n > 1 ? `×${e.n} ${signedUsd(e.pnl)}` : signedUsd(e.pnl), size: 1 });
      }
      // With `trade` the positions are draggable lines of their own; otherwise they are price lines.
      if (!hasTrade) for (const p of bot.open) {
        const buy = p.side === "BUY";
        add({ price: p.openPrice, title: `${p.side} ${p.lots} ${signedUsd(p.profit)}`, color: buy ? d.colors.up : d.colors.down, lineWidth: 2, lineStyle: 0, axisLabelVisible: true });
        if (p.sl > 0) add({ price: p.sl, title: "SL", color: d.colors.down, lineWidth: 1, lineStyle: 1, axisLabelVisible: true });
        if (p.tp > 0) add({ price: p.tp, title: "TP", color: d.colors.up, lineWidth: 1, lineStyle: 1, axisLabelVisible: true });
      }
    }
    if (show.trades && !hasTrade) {
      for (const l of extra) add({ price: l.price, title: l.title, color: l.tone === "up" ? d.colors.up : l.tone === "down" ? d.colors.down : d.colors.muted, lineWidth: 1, lineStyle: 2, axisLabelVisible: true });
    }
    marks.sort((a, b) => (a.time as number) - (b.time as number));
    d.markers.setMarkers(marks);
  }, [drawnAt, levels, bot, show, extra, hasTrade]);

  // Once the bar on screen has closed, the stored bars are fetched again: they replace the bars the page built from
  // the prices it saw, and fill every bar it never saw (a hidden tab or a sleeping computer polls no prices).
  const quoteRef = useRef(quote);
  useEffect(() => { quoteRef.current = quote; }, [quote]);
  const resync = useCallback((d: Drawn) => resyncBars(d, () => drawn.current === d, () => quoteRef.current, (rows) => {
    setLastBar(rows[rows.length - 1]);
    setDrawnAt((n) => n + 1);
  }), []);

  // The bar still forming follows the live price; a new bar opens when its time comes.
  useEffect(() => {
    const d = drawn.current;
    if (!d || status !== "ok" || !quote) return;
    if (barClosedSince(d.rows, d.tf, quote.at)) void resync(d);
    if (!quote.live) return;
    const rows = withLive(d.rows, d.tf, quote.price, quote.at);
    if (rows === d.rows) return;
    d.rows = rows;
    const last = rows[rows.length - 1];
    try {
      const data = mainData(d, d.type === "heikin" ? rows.slice(-2) : [last]);
      d.series.update(data[data.length - 1]);
      d.byTime.set(d.at(last.time) as number, last);
      paintIndicators(d);
    } catch { /* the chart was rebuilt between the two effects */ }
    setLastBar(last);
  }, [quote, status, resync]);

  // A trade picked in the history: scroll so it sits in view.
  useEffect(() => {
    const d = drawn.current;
    if (!d || !focus) return;
    const opens = d.rows.map((r) => r.time);
    const bar = snapToBars(focus.at, opens, CHART_TF_MS[d.tf]);
    const i = bar === null ? -1 : opens.indexOf(bar);
    if (i >= 0) d.chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, i - 50), to: i + 30 });
  }, [focus, drawnAt]);

  // Ctrl+Z / Ctrl+Y (and Cmd on a Mac) undo and redo drawings.
  const histRef = useRef(hist);
  useEffect(() => { histRef.current = hist; });
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || !(e.ctrlKey || e.metaKey)) return;
      if (e.key.toLowerCase() === "z" && !e.shiftKey) { e.preventDefault(); histRef.current.undo(); }
      else if (e.key.toLowerCase() === "y" || (e.key.toLowerCase() === "z" && e.shiftKey)) { e.preventDefault(); histRef.current.redo(); }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);

  const goRange = (r: (typeof RANGES)[number]) => {
    fitSpan.current = r.ms;
    setScale((s) => ({ ...s, auto: true }));
    if (r.tf === tf) {
      const d = drawn.current;
      if (d) {
        const from = d.rows[d.rows.length - 1].time - r.ms;
        const i = Math.max(0, d.rows.findIndex((k) => k.time >= from));
        d.chart.timeScale().setVisibleLogicalRange({ from: i, to: d.rows.length + 4 });
      }
      fitSpan.current = null;
    } else pick(r.tf);
  };

  const snapshot = async () => {
    const d = drawn.current, el = ref.current;
    if (!d || !el) return;
    const canvas = d.chart.takeScreenshot(true);
    const ctx = canvas.getContext("2d");
    const svg = svgRef.current;
    if (ctx && svg && !hidden) {
      // The drawings are an SVG over the canvas: copy it with its colours written out, then paint it on.
      const copy = svg.cloneNode(true) as SVGSVGElement;
      const src = svg.querySelectorAll("*"), dst = copy.querySelectorAll("*");
      src.forEach((node, i) => {
        const cs = getComputedStyle(node as Element), out = dst[i] as SVGElement;
        for (const k of ["fill", "stroke", "stroke-width", "stroke-dasharray", "fill-opacity", "stroke-opacity", "opacity", "font-size", "font-weight", "font-family", "paint-order"]) out.style.setProperty(k, cs.getPropertyValue(k));
      });
      copy.setAttribute("width", String(el.clientWidth));
      copy.setAttribute("height", String(el.clientHeight));
      copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
      const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copy)], { type: "image/svg+xml" }));
      await new Promise<void>((done) => {
        const img = new Image();
        img.onload = () => { ctx.drawImage(img, 0, 0, canvas.width, canvas.height); done(); };
        img.onerror = () => done();
        img.src = url;
      });
      URL.revokeObjectURL(url);
    }
    const a = document.createElement("a");
    a.download = `XAUUSD-${CHART_TF_LABEL[tf]}-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-")}.png`;
    a.href = canvas.toDataURL("image/png");
    a.click();
  };

  const shown = hover ?? lastBar;
  const change = shown && shown.open ? ((shown.close - shown.open) / shown.open) * 100 : null;
  const sel = drawings.find((x) => x.id === selected) ?? null;
  const patchSel = (p: Partial<Drawing>) => {
    if (!sel) return;
    setDrawings((ds) => ds.map((x) => (x.id === sel.id ? { ...x, ...p } : x)));
    if (p.color) setStyle((s) => ({ ...s, color: p.color! }));
    if (p.w) setStyle((s) => ({ ...s, w: p.w! }));
  };
  const tb = "flex h-9 min-w-9 shrink-0 items-center justify-center gap-1.5 rounded-md px-2 text-sm text-zinc-300 transition-colors hover:bg-zinc-800 hover:text-zinc-50 disabled:opacity-35 disabled:hover:bg-transparent";
  const openMenu = (id: "tf" | "type" | "ind") => (e: React.MouseEvent<HTMLElement>) => { const el = e.currentTarget; setMenu((m) => (m?.id === id ? null : { id, el })); };
  const typeName = (k: ChartType) => ({ candles: t("Лаа", "Candles"), hollow: "Hollow candles", bars: "Bars", line: t("Шугам", "Line"), area: "Area", heikin: "Heikin Ashi" }[k]);
  const sep = <span aria-hidden className="mx-0.5 h-5 w-px shrink-0 bg-zinc-800" />;

  return (
    <div ref={ownRef} className={`${bare ? "" : "card px-0 pb-0 pt-0 sm:px-0"} overflow-hidden ${outer ? "" : ownBox}`}>
      {!outer && <FullscreenExit fs={fs} />}
      {/* The top bar: timeframe, chart type, indicators, undo and redo; the live mark, a snapshot and full screen. */}
      <div className="flex items-center gap-0.5 overflow-x-auto border-b border-zinc-800 px-1.5 py-1 [scrollbar-width:none]">
        <button type="button" className={`${tb} font-semibold sm:hidden`} onClick={openMenu("tf")} aria-label={t("Цагийн хүрээ", "Timeframe")} aria-expanded={menu?.id === "tf"}>{CHART_TF_LABEL[tf]}<span aria-hidden className="text-[10px] text-zinc-500">▾</span></button>
        <div role="group" aria-label={t("Цагийн хүрээ", "Timeframe")} className="hidden shrink-0 sm:flex">
          {CHART_TFS.map((v) => (
            <button key={v} type="button" onClick={() => pick(v)} aria-pressed={tf === v}
              className={`h-9 min-w-9 shrink-0 rounded-md px-1.5 text-[13px] tabular-nums transition-colors ${tf === v ? "bg-sky-500/15 font-bold text-sky-300" : "text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"}`}>{CHART_TF_LABEL[v]}</button>
          ))}
        </div>
        {sep}
        <button type="button" className={tb} onClick={openMenu("type")} title={typeName(type)} aria-label={t("Чартын төрөл", "Chart type")} aria-expanded={menu?.id === "type"}><Icon d={TYPE_ICON[type]} /></button>
        <button type="button" className={tb} onClick={openMenu("ind")} aria-expanded={menu?.id === "ind"}>
          <span aria-hidden className="font-serif text-base italic leading-none">ƒx</span><span className="hidden sm:inline">Indicators</span>
          {inds.length > 0 && <span className="rounded bg-zinc-800 px-1 text-[10px] tabular-nums text-zinc-400">{inds.length}</span>}
        </button>
        {sep}
        <button type="button" className={tb} onClick={hist.undo} disabled={!hist.canUndo} title={t("Буцаах (Ctrl+Z)", "Undo (Ctrl+Z)")} aria-label={t("Буцаах", "Undo")}><Icon d="M9 14 4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3" /></button>
        <button type="button" className={tb} onClick={hist.redo} disabled={!hist.canRedo} title={t("Дахин хийх (Ctrl+Y)", "Redo (Ctrl+Y)")} aria-label={t("Дахин хийх", "Redo")}><Icon d="m15 14 5-5-5-5M20 9H9a5 5 0 0 0 0 10h3" /></button>
        <span className="flex-1" />
        <LiveBadge className="hidden sm:inline-flex" />
        <button type="button" className={tb} onClick={() => void snapshot()} title={t("Зураг авах (PNG)", "Take a snapshot (PNG)")} aria-label={t("Зураг авах", "Take a snapshot")}><Icon d="M4 8h3l2-3h6l2 3h3v11H4zM12 10a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7" /></button>
        <FullscreenButton fs={fs} />
      </div>
      {menu?.id === "tf" && (
        <Popover anchor={menu.el} onClose={() => setMenu(null)} side="below" width={200} title={t("Цагийн хүрээ", "Timeframe")}>
          {CHART_TFS.map((v) => <button key={v} type="button" role="menuitemradio" aria-checked={tf === v} className={menuRow(tf === v)} onClick={() => { pick(v); setMenu(null); }}>{CHART_TF_LABEL[v]}</button>)}
        </Popover>
      )}
      {menu?.id === "type" && (
        <Popover anchor={menu.el} onClose={() => setMenu(null)} side="below" width={220} title={t("Чартын төрөл", "Chart type")}>
          {CHART_TYPES.map((k) => <button key={k} type="button" role="menuitemradio" aria-checked={type === k} className={menuRow(type === k)} onClick={() => { pickType(k); setMenu(null); }}><Icon d={TYPE_ICON[k]} />{typeName(k)}</button>)}
        </Popover>
      )}
      {menu?.id === "ind" && (
        <Popover anchor={menu.el} onClose={() => setMenu(null)} side="below" width={280} title="Indicators">
          {INDICATORS.map((x) => (
            <button key={x.id} type="button" role="menuitemcheckbox" aria-checked={inds.includes(x.id)} className={menuRow(inds.includes(x.id))} onClick={() => toggleInd(x.id)}>
              <span aria-hidden className={`flex h-4 w-4 items-center justify-center rounded border text-[10px] ${inds.includes(x.id) ? "border-sky-400 bg-sky-500 text-zinc-950" : "border-zinc-600"}`}>{inds.includes(x.id) ? "✓" : ""}</span>
              <span className="flex-1">{x.name}</span>{x.pane && <span className="text-[10px] text-zinc-500">{t("доор", "pane")}</span>}
            </button>
          ))}
          <hr className="my-1 border-zinc-800" />
          <button type="button" role="menuitemcheckbox" aria-checked={show.levels} disabled={!levels} className={`${menuRow(show.levels && !!levels)} disabled:opacity-40`} onClick={() => setShow((s) => ({ ...s, levels: !s.levels }))}>
            <span aria-hidden className={`flex h-4 w-4 items-center justify-center rounded border text-[10px] ${show.levels && levels ? "border-sky-400 bg-sky-500 text-zinc-950" : "border-zinc-600"}`}>{show.levels && levels ? "✓" : ""}</span>{t("Өдрийн түвшин (Pivot, R1, S1)", "Day levels (Pivot, R1, S1)")}
          </button>
          <button type="button" role="menuitemcheckbox" aria-checked={show.trades} disabled={!bot} className={`${menuRow(show.trades && !!bot)} disabled:opacity-40`} onClick={() => setShow((s) => ({ ...s, trades: !s.trades }))}>
            <span aria-hidden className={`flex h-4 w-4 items-center justify-center rounded border text-[10px] ${show.trades && bot ? "border-sky-400 bg-sky-500 text-zinc-950" : "border-zinc-600"}`}>{show.trades && bot ? "✓" : ""}</span>{owner === "demo" ? t("Миний арилжаа", "My trades") : t("Роботын арилжаа", "Robot trades")}
          </button>
        </Popover>
      )}
      <div className="flex flex-col sm:flex-row">
        <DrawToolbar tool={tool} setTool={setTool} cursor={cursor} setCursor={setCursor} magnetMode={magnetMode} setMagnet={setMagnet} keep={keep} setKeep={setKeep}
          locked={locked} setLocked={setLocked} hidden={hidden} setHidden={setHidden} icon={style.icon} setIcon={(i) => setStyle((s) => ({ ...s, icon: i }))}
          onClear={() => { setDrawings(() => []); setSelected(null); }} count={drawings.length} />
        <div className={`relative min-w-0 flex-1 border-t border-zinc-800 sm:border-t-0 ${height ?? (fs.full ? "h-[calc(100dvh-170px)] min-h-[380px]" : "h-[62dvh] max-h-[680px] min-h-[380px]")}`}>
          <div ref={ref} className="absolute inset-0" />
          {/* The bar under the pointer (or the newest): open, high, low, close and its move, and the indicators on. */}
          <div className="pointer-events-none absolute left-2 top-1.5 z-[6] max-w-[calc(100%-90px)] space-y-0.5 text-[11px] tabular-nums text-zinc-400 sm:text-xs" aria-live="off">
            {shown && <p className="flex flex-wrap gap-x-2">
              <span className="font-semibold text-zinc-200">XAUUSD · {CHART_TF_LABEL[tf]}</span>
              <span>O<b className={`ml-0.5 font-medium ${change !== null && change < 0 ? "text-red-400" : "text-emerald-400"}`}>{px(shown.open)}</b></span>
              <span>H<b className={`ml-0.5 font-medium ${change !== null && change < 0 ? "text-red-400" : "text-emerald-400"}`}>{px(shown.high)}</b></span>
              <span>L<b className={`ml-0.5 font-medium ${change !== null && change < 0 ? "text-red-400" : "text-emerald-400"}`}>{px(shown.low)}</b></span>
              <span>C<b className={`ml-0.5 font-medium ${change !== null && change < 0 ? "text-red-400" : "text-emerald-400"}`}>{px(shown.close)}</b></span>
              {change !== null && <span className={change > 0 ? "text-emerald-400" : change < 0 ? "text-red-400" : ""}>{change > 0 ? "+" : ""}{change.toFixed(2)}%</span>}
            </p>}
            {inds.filter((x) => !INDICATORS.find((i) => i.id === x)?.pane).length > 0 && (
              <p className="flex flex-wrap gap-x-2 text-[10px] sm:text-[11px]">{INDICATORS.filter((x) => !x.pane && inds.includes(x.id)).map((x) => <span key={x.id}>{x.name}</span>)}</p>
            )}
          </div>
          {status === "ok" && <DrawingLayer getHandle={getHandle} version={drawnAt} tool={tool} setTool={setTool} drawings={drawings} setDrawings={setDrawings}
            selected={selected} setSelected={setSelected} magnetMode={magnetMode} style={style} keep={keep} locked={locked} hidden={hidden} cursor={cursor}
            onPlan={onPlan} svgRef={svgRef} editNonce={editNonce} />}
          {status === "ok" && trade && show.trades && <TradeLines getHandle={getHandle} version={drawnAt} trade={trade} />}
          {sel && !tool && !hidden && (
            <DrawStyleBar d={sel} onChange={patchSel}
              onClone={() => { const copy = { ...sel, id: crypto.randomUUID() }; setDrawings((ds) => [...ds, copy]); setSelected(copy.id); }}
              onDelete={() => { setDrawings((ds) => ds.filter((x) => x.id !== sel.id)); setSelected(null); }}
              onEdit={() => setEditNonce((e) => ({ id: sel.id, n: (e?.n ?? 0) + 1 }))} />
          )}
          {status !== "ok" && (
            <div className="absolute inset-0 flex items-center justify-center gap-2 px-6 text-center text-sm text-zinc-500">
              {status !== "error" && <span aria-hidden className="h-1.5 w-1.5 animate-pulse rounded-full bg-zinc-500" />}
              {status === "loading" ? t("Ачаалж байна…", "Loading…") : status === "empty" ? t("Дата ачаалж байна", "Loading data")
                : (tf === "1min" || tf === "5min") ? t("M1, M5-ын дата түр ирсэнгүй. Хэдэн минутын дараа дахин оролдоорой, эсвэл өөр хугацаа сонгоно уу.", "M1 and M5 data did not come through just now. Try again in a few minutes, or pick another timeframe.")
                : t("Чартын дата татаж чадсангүй. Хуудсаа дахин ачаална уу.", "Could not load chart data. Reload the page.")}
            </div>
          )}
        </div>
      </div>
      {/* The bottom bar: quick ranges, the clock, and the price scale's modes. */}
      <div className="flex items-center gap-0.5 overflow-x-auto border-t border-zinc-800 px-1.5 py-1 text-xs [scrollbar-width:none]">
        {RANGES.map((r) => <button key={r.id} type="button" onClick={() => goRange(r)} className="h-8 min-w-8 shrink-0 rounded-md px-1.5 font-medium text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100">{r.id}</button>)}
        <span className="flex-1" />
        <Clock zone={zone} timeZone={timeZone} />
        {sep}
        {([[2, "%", t("Хувиар", "Percent")], [1, "log", t("Логарифм", "Logarithmic")]] as const).map(([m, label, name]) => (
          <button key={m} type="button" aria-pressed={scale.mode === m} title={name} onClick={() => setScale((s) => ({ ...s, mode: s.mode === m ? 0 : m }))}
            className={`h-8 min-w-8 shrink-0 rounded-md px-1.5 font-medium ${scale.mode === m ? "text-sky-300" : "text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"}`}>{label}</button>
        ))}
        <button type="button" aria-pressed={scale.auto} title={t("Үнийн хуваарийг автоматаар тааруулах", "Fit the price scale automatically")}
          onClick={() => setScale((s) => ({ ...s, auto: !s.auto }))}
          className={`h-8 min-w-8 shrink-0 rounded-md px-1.5 font-medium ${scale.auto ? "text-sky-300" : "text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"}`}>auto</button>
      </div>
    </div>
  );
}

/** The time now in the viewer's zone, ticking each second, as TradingView shows it under the chart. */
function Clock({ zone, timeZone }: { zone: string; timeZone: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the clock starts after mount (no server time)
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const fmt = useMemo(() => new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }), [timeZone]);
  if (now === null) return null;
  return <span className="shrink-0 px-1.5 tabular-nums text-zinc-400">{fmt.format(now)} <span className="text-zinc-500">{zone}</span></span>;
}
