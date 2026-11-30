/**
 * Chart drawings (trend lines, levels, zones, Fibonacci, notes, long/short plans) kept as time and price, so they
 * stay put on every timeframe. Pure: the layer that draws them is components/chart/DrawingLayer.tsx.
 */
export type Pt = { t: number; p: number }; // epoch ms (UTC), price
export const DRAW_KINDS = [
  // lines and channels
  "trend", "ray", "info", "extended", "angle", "hline", "hray", "vline", "cross", "channel", "regression", "pitchfork",
  // Fibonacci
  "fib", "fibext", "fibtime",
  // patterns
  "xabcd", "abcd", "hs", "elliott", "elliottabc", "threedrives",
  // plans and measures
  "long", "short", "prange", "drange", "dprange",
  // brushes and shapes
  "brush", "highlighter", "arrow", "arrowup", "arrowdown", "rect", "circle", "ellipse", "path", "polyline", "tri", "curve",
  // notes
  "text", "callout", "pricelabel", "flag",
  // stickers
  "icon",
] as const;
export type DrawKind = (typeof DRAW_KINDS)[number];
export const DRAW_COLORS = ["amber", "blue", "green", "red", "white", "purple", "pink", "orange", "cyan", "gray"] as const;
export type DrawColor = (typeof DRAW_COLORS)[number];
export const ICONS = ["⭐", "🚀", "🔥", "👍", "👎", "💰", "⚠️", "✅", "❌", "🎯", "📈", "📉", "🐂", "🐻", "💎", "⏰", "❓", "❗", "🛑", "💡"] as const;
export type Drawing = {
  id: string; kind: DrawKind; a: Pt; b?: Pt; c?: Pt; /** every point, for tools with more than three or a free stroke */ pts?: Pt[];
  color: DrawColor; text?: string; /** line width 1–4 */ w?: 1 | 2 | 3 | 4; /** 0 solid, 1 dashed, 2 dotted */ dash?: 0 | 1 | 2;
  /** cannot be moved */ lock?: boolean; icon?: string;
};

export const DRAWINGS_MAX = 300;
export const TEXT_MAX = 120;
export const FIB_RATIOS = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1];
const NEEDS: Record<DrawKind, number | "multi" | "free"> = {
  trend: 2, ray: 2, info: 2, extended: 2, angle: 2, hline: 1, hray: 1, vline: 1, cross: 1, channel: 3, regression: 2, pitchfork: 3,
  fib: 2, fibext: 3, fibtime: 2,
  xabcd: 5, abcd: 4, hs: 7, elliott: 6, elliottabc: 4, threedrives: 7,
  long: 1, short: 1, prange: 2, drange: 2, dprange: 2,
  brush: "free", highlighter: "free", arrow: 2, arrowup: 1, arrowdown: 1, rect: 2, circle: 2, ellipse: 2, path: "multi", polyline: "multi", tri: 3, curve: 3,
  text: 1, callout: 2, pricelabel: 1, flag: 1,
  icon: 1,
};
/** How a tool is placed: a number of clicks, clicks until finished ("multi"), or one dragged stroke ("free"). */
export const pointsNeeded = (k: DrawKind) => NEEDS[k];
/** Kinds placed with one click. */
export const ONE_CLICK: ReadonlySet<DrawKind> = new Set(DRAW_KINDS.filter((k) => NEEDS[k] === 1));
/** Kinds that keep their points in a list rather than in a, b and c. */
const inList = (k: DrawKind) => { const n = NEEDS[k]; return typeof n !== "number" || n > 3; };

/** Labels put on a pattern's points, in order. */
export const PATTERN_LABELS: Partial<Record<DrawKind, string[]>> = {
  xabcd: ["X", "A", "B", "C", "D"], abcd: ["A", "B", "C", "D"], hs: ["", "LS", "", "H", "", "RS", ""],
  elliott: ["0", "1", "2", "3", "4", "5"], elliottabc: ["0", "A", "B", "C"], threedrives: ["", "1", "", "2", "", "3", ""],
};

/** All of a drawing's points, in order. */
export function pointsOf(d: Drawing): Pt[] {
  if (d.pts) return d.pts;
  return [d.a, d.b, d.c].filter((p): p is Pt => !!p);
}
/** The drawing with these points, in a, b and c or in the list as the kind keeps them. */
export function withPoints(d: Drawing, pts: Pt[]): Drawing {
  if (inList(d.kind)) return { ...d, a: pts[0], pts };
  const out: Drawing = { ...d, a: pts[0] };
  delete out.pts;
  if (pts[1]) out.b = pts[1]; else delete out.b;
  if (pts[2]) out.c = pts[2]; else delete out.c;
  return out;
}
const r2 = (n: number) => Math.round(n * 100) / 100;
/** The drawing moved by a time and a price. */
export function shiftDrawing(d: Drawing, dt: number, dp: number): Drawing {
  return withPoints(d, pointsOf(d).map((q) => ({ t: q.t + dt, p: r2(q.p + dp) })));
}

/** A move from `a` to `b`: in price, in percent of `a`, in bars and in time. */
export function measure(a: Pt, b: Pt, opens: readonly number[], step: number) {
  const la = timeToLogical(a.t, opens, step) ?? 0, lb = timeToLogical(b.t, opens, step) ?? 0;
  const dp = r2(b.p - a.p);
  return { dp, pct: a.p ? (dp / a.p) * 100 : 0, bars: Math.round(lb - la), ms: b.t - a.t };
}

export const FIB_EXT = [0, 0.382, 0.618, 1, 1.272, 1.618, 2, 2.618];
/** Trend-based extension: the leg from `a` to `b`, projected from `c`. */
export const fibExtLevels = (a: number, b: number, c: number) => FIB_EXT.map((ratio) => ({ ratio, price: r2(c + (b - a) * ratio) }));
/** Bars from the first point at which Fibonacci time zones fall (scaled by the bars between the two points). */
export const FIB_TIME = [0, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144];

/** A least-squares line through the closes from `t1` to `t2`: its price at each end and the closes' spread around it. */
export function regressionLine(rows: readonly { time: number; close: number }[], t1: number, t2: number): { p1: number; p2: number; dev: number } | null {
  const lo = Math.min(t1, t2), hi = Math.max(t1, t2);
  const ys = rows.filter((r) => r.time >= lo && r.time <= hi).map((r) => r.close);
  const n = ys.length;
  if (n < 2) return null;
  const mx = (n - 1) / 2, my = ys.reduce((s, y) => s + y, 0) / n;
  let sxy = 0, sxx = 0;
  ys.forEach((y, i) => { sxy += (i - mx) * (y - my); sxx += (i - mx) ** 2; });
  const k = sxy / sxx, b = my - k * mx;
  const dev = Math.sqrt(ys.reduce((s, y, i) => s + (y - (b + k * i)) ** 2, 0) / n);
  return t1 <= t2 ? { p1: b, p2: b + k * (n - 1), dev } : { p1: b + k * (n - 1), p2: b, dev };
}

/** The angle of a line on screen in degrees, up being positive (screen y grows downwards). */
export const angleDeg = (dx: number, dy: number) => (dy === 0 ? (dx < 0 ? 180 : 0) : (Math.atan2(-dy, dx) * 180) / Math.PI);

/** A stroke thinned to at most `max` points, keeping the first and the last. */
export function simplify(pts: readonly Pt[], max = 300): Pt[] {
  if (pts.length <= max) return [...pts];
  const step = (pts.length - 1) / (max - 1);
  return Array.from({ length: max }, (_, i) => pts[Math.round(i * step)]);
}

/** Where a time falls among the bars: a bar's open is its index, between bars is in between, past the ends one bar a step. */
export function timeToLogical(t: number, opens: readonly number[], step: number): number | null {
  const n = opens.length;
  if (!n) return null;
  if (t <= opens[0]) return (t - opens[0]) / step;
  if (t >= opens[n - 1]) return n - 1 + (t - opens[n - 1]) / step;
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (opens[mid] <= t) lo = mid; else hi = mid; }
  return lo + (t - opens[lo]) / (opens[hi] - opens[lo]);
}

export function logicalToTime(l: number, opens: readonly number[], step: number): number | null {
  const n = opens.length;
  if (!n) return null;
  if (l <= 0) return opens[0] + l * step;
  if (l >= n - 1) return opens[n - 1] + (l - (n - 1)) * step;
  const i = Math.floor(l);
  return opens[i] + (l - i) * (opens[i + 1] - opens[i]);
}

/** A price pulled to the bar's nearest open, high, low or close when it lies within `reach`. */
export function magnet(price: number, bar: { open: number; high: number; low: number; close: number } | null, reach: number): number {
  if (!bar) return price;
  const best = [bar.open, bar.high, bar.low, bar.close].reduce((a, b) => (Math.abs(b - price) < Math.abs(a - price) ? b : a));
  return Math.abs(best - price) <= reach ? best : price;
}

/** Retracement levels of a swing from `start` to `end`: 0 at the end, 1 back at the start. */
export const fibLevels = (start: number, end: number) => FIB_RATIOS.map((ratio) => ({ ratio, price: end - (end - start) * ratio }));

/** A long or short plan: `a` the entry (and where it starts), `b` the target (and where it ends), `c` the stop. */
export function positionStats(d: Drawing) {
  const entry = d.a.p, tp = d.b?.p ?? d.a.p, sl = d.c?.p ?? d.a.p;
  const reward = Math.round(Math.abs(tp - entry) * 100) / 100, risk = Math.round(Math.abs(entry - sl) * 100) / 100;
  return { side: d.kind === "short" ? "SELL" as const : "BUY" as const, entry, tp, sl, reward, risk, rr: risk > 0 ? Math.round((reward / risk) * 100) / 100 : 0 };
}

/** A new plan at a click: the stop `dist` away, the target twice as far, twenty bars wide. */
export function newPosition(kind: "long" | "short", at: Pt, dist: number, step: number): Drawing {
  const up = kind === "long" ? 1 : -1;
  const r = (n: number) => Math.round(n * 100) / 100;
  return { id: crypto.randomUUID(), kind, a: at, b: { t: at.t + 20 * step, p: r(at.p + up * 2 * dist) }, c: { t: at.t, p: r(at.p - up * dist) }, color: kind === "long" ? "green" : "red" };
}

const okPt = (x: unknown): x is Pt => !!x && typeof x === "object" && Number.isFinite((x as Pt).t) && Number.isFinite((x as Pt).p);

/** Drawings as saved, checked: anything broken or unknown is dropped, text is cut short, the count is capped. */
export function parseDrawings(raw: unknown): Drawing[] {
  if (!Array.isArray(raw)) return [];
  const out: Drawing[] = [];
  for (const x of raw) {
    if (out.length >= DRAWINGS_MAX) break;
    if (!x || typeof x !== "object") continue;
    const d = x as Record<string, unknown>;
    if (typeof d.id !== "string" || !(DRAW_KINDS as readonly string[]).includes(d.kind as string) || !okPt(d.a)) continue;
    if (d.b !== undefined && !okPt(d.b)) continue;
    if (d.c !== undefined && !okPt(d.c)) continue;
    const kind = d.kind as DrawKind;
    const need = NEEDS[kind];
    const color = (DRAW_COLORS as readonly string[]).includes(d.color as string) ? (d.color as DrawColor) : "amber";
    const item: Drawing = { id: d.id.slice(0, 64), kind, a: { t: (d.a as Pt).t, p: (d.a as Pt).p }, color };
    if (inList(kind)) {
      if (!Array.isArray(d.pts) || !d.pts.every(okPt)) continue;
      const pts = (d.pts as Pt[]).map((q) => ({ t: q.t, p: q.p }));
      if (pts.length < (typeof need === "number" ? need : 2)) continue;
      item.pts = simplify(typeof need === "number" ? pts.slice(0, need) : pts, 400);
      item.a = item.pts[0];
    } else {
      if (typeof need === "number" && need >= 2 && !d.b) continue;
      if (typeof need === "number" && need >= 3 && !d.c) continue;
      if ((kind === "long" || kind === "short") && (!d.b || !d.c)) continue;
      if (d.b) item.b = { t: (d.b as Pt).t, p: (d.b as Pt).p };
      if (d.c) item.c = { t: (d.c as Pt).t, p: (d.c as Pt).p };
    }
    if (typeof d.text === "string") item.text = d.text.slice(0, TEXT_MAX);
    if (d.w === 1 || d.w === 2 || d.w === 3 || d.w === 4) item.w = d.w;
    if (d.dash === 0 || d.dash === 1 || d.dash === 2) item.dash = d.dash;
    if (d.lock === true) item.lock = true;
    if (kind === "icon") item.icon = (ICONS as readonly string[]).includes(d.icon as string) ? (d.icon as string) : ICONS[0];
    out.push(item);
  }
  return out;
}
