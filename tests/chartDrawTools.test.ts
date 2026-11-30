import { describe, expect, it } from "vitest";
import {
  fibExtLevels, FIB_TIME, measure, parseDrawings, pointsNeeded, pointsOf, regressionLine, simplify, withPoints, shiftDrawing, angleDeg, DRAW_KINDS, type Drawing,
} from "@/lib/chartDraw";

const H = 36e5;

describe("how many clicks each tool takes", () => {
  it("one for levels, marks and plans; two for lines and boxes; three for channels; more for patterns", () => {
    expect(pointsNeeded("hline")).toBe(1);
    expect(pointsNeeded("icon")).toBe(1);
    expect(pointsNeeded("long")).toBe(1);
    expect(pointsNeeded("trend")).toBe(2);
    expect(pointsNeeded("dprange")).toBe(2);
    expect(pointsNeeded("channel")).toBe(3);
    expect(pointsNeeded("pitchfork")).toBe(3);
    expect(pointsNeeded("xabcd")).toBe(5);
    expect(pointsNeeded("hs")).toBe(7);
    expect(pointsNeeded("path")).toBe("multi");
    expect(pointsNeeded("brush")).toBe("free");
  });
  it("every tool has a count", () => {
    for (const k of DRAW_KINDS) expect(pointsNeeded(k)).toBeDefined();
  });
});

describe("points in and out", () => {
  it("up to three points sit in a, b and c; more go in the list", () => {
    const tri = withPoints({ id: "1", kind: "channel", a: { t: 0, p: 1 }, color: "amber" }, [{ t: 0, p: 1 }, { t: H, p: 2 }, { t: 0, p: 3 }]);
    expect(tri).toMatchObject({ a: { t: 0, p: 1 }, b: { t: H, p: 2 }, c: { t: 0, p: 3 } });
    expect(tri.pts).toBeUndefined();
    const five = Array.from({ length: 5 }, (_, i) => ({ t: i * H, p: 100 + i }));
    const x = withPoints({ id: "2", kind: "xabcd", a: five[0], color: "blue" }, five);
    expect(x.pts).toHaveLength(5);
    expect(x.a).toEqual(five[0]);
    expect(pointsOf(x)).toEqual(five);
    expect(pointsOf(tri)).toHaveLength(3);
  });
  it("moving a drawing moves every point by the same time and price", () => {
    const d: Drawing = { id: "1", kind: "path", a: { t: 0, p: 10 }, pts: [{ t: 0, p: 10 }, { t: H, p: 12 }], color: "amber" };
    const m = shiftDrawing(d, H, 1.5);
    expect(pointsOf(m)).toEqual([{ t: H, p: 11.5 }, { t: 2 * H, p: 13.5 }]);
  });
});

describe("the measuring tools", () => {
  it("a price and date range: the move, its percent, the bars and the time between", () => {
    const opens = [0, H, 2 * H, 3 * H, 4 * H];
    const m = measure({ t: 0, p: 100 }, { t: 4 * H, p: 105 }, opens, H);
    expect(m.dp).toBe(5);
    expect(m.pct).toBeCloseTo(5);
    expect(m.bars).toBe(4);
    expect(m.ms).toBe(4 * H);
    expect(measure({ t: 4 * H, p: 105 }, { t: 0, p: 100 }, opens, H)).toMatchObject({ dp: -5, bars: -4 });
  });
  it("Fibonacci extension projects the first leg from the third point", () => {
    const lv = fibExtLevels(100, 120, 110);
    expect(lv.find((l) => l.ratio === 1)!.price).toBe(130);
    expect(lv.find((l) => l.ratio === 1.618)!.price).toBeCloseTo(142.36);
    expect(lv.find((l) => l.ratio === 0)!.price).toBe(110);
  });
  it("Fibonacci time zones run on the Fibonacci numbers", () => {
    expect(FIB_TIME.slice(0, 8)).toEqual([0, 1, 2, 3, 5, 8, 13, 21]);
  });
  it("a regression line fits the closes between the two points", () => {
    const rows = Array.from({ length: 10 }, (_, i) => ({ time: i * H, close: 100 + 2 * i }));
    const r = regressionLine(rows, 2 * H, 7 * H)!;
    expect(r.p1).toBeCloseTo(104);
    expect(r.p2).toBeCloseTo(114);
    expect(r.dev).toBeCloseTo(0);
    expect(regressionLine(rows, 3 * H, 3 * H)).toBeNull();
  });
  it("the angle of a line on screen, up being positive", () => {
    expect(angleDeg(10, -10)).toBeCloseTo(45);
    expect(angleDeg(10, 0)).toBe(0);
  });
});

describe("brush strokes", () => {
  it("a long stroke is thinned, keeping its first and last point", () => {
    const pts = Array.from({ length: 1000 }, (_, i) => ({ t: i, p: i }));
    const s = simplify(pts, 200);
    expect(s.length).toBeLessThanOrEqual(200);
    expect(s[0]).toEqual(pts[0]);
    expect(s.at(-1)).toEqual(pts.at(-1));
    expect(simplify(pts.slice(0, 5), 200)).toHaveLength(5);
  });
});

describe("what may be saved", () => {
  it("keeps the new tools with their style, and drops a pattern short of points", () => {
    const ok = { id: "a", kind: "xabcd", a: { t: 0, p: 1 }, pts: Array.from({ length: 5 }, (_, i) => ({ t: i, p: i })), color: "purple", w: 3, dash: 1, lock: true };
    const short = { ...ok, id: "b", pts: ok.pts.slice(0, 3) };
    const icon = { id: "c", kind: "icon", a: { t: 0, p: 1 }, color: "amber", icon: "🚀" };
    const badIcon = { ...icon, id: "d", icon: "<script>" };
    const out = parseDrawings([ok, short, icon, badIcon, { ...ok, id: "e", w: 9, dash: 7, color: "nope" }]);
    expect(out.map((d) => d.id)).toEqual(["a", "c", "d", "e"]);
    expect(out[0]).toMatchObject({ w: 3, dash: 1, lock: true, color: "purple" });
    expect(out[2].icon).toBe("⭐");
    expect(out[3]).toMatchObject({ color: "amber" });
    expect(out[3].w).toBeUndefined();
    expect(out[3].dash).toBeUndefined();
  });
  it("a path needs at least two points, a brush is capped", () => {
    const one = { id: "p", kind: "path", a: { t: 0, p: 1 }, pts: [{ t: 0, p: 1 }], color: "amber" };
    const long = { id: "q", kind: "brush", a: { t: 0, p: 1 }, pts: Array.from({ length: 2000 }, (_, i) => ({ t: i, p: i })), color: "amber" };
    const out = parseDrawings([one, long]);
    expect(out.map((d) => d.id)).toEqual(["q"]);
    expect(out[0].pts!.length).toBeLessThanOrEqual(400);
  });
});
