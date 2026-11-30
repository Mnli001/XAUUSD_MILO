import { describe, expect, it } from "vitest";
import { barClosedSince, mergeRows, withLive } from "@/lib/liveBar";

const t = (hm: string) => Date.parse(`2026-11-30T${hm}:00Z`);
const bar = (hm: string, close: number) => ({ time: t(hm), open: close, high: close, low: close, close });

describe("keeping an open chart's bars complete", () => {
  it("a bar has closed since the page's newest bar once the price reaches the next bar's time", () => {
    const rows = [bar("06:48", 1), bar("06:49", 2)];
    expect(barClosedSince(rows, "1min", t("06:49") + 59_000)).toBe(false);
    expect(barClosedSince(rows, "1min", t("06:50"))).toBe(true);
    expect(barClosedSince(rows, "1min", t("08:05") + 20_000)).toBe(true); // the tab came back after an hour away
    expect(barClosedSince([], "1min", t("06:50"))).toBe(false);
  });

  it("the stored bars replace the page's own, and bars the server has not stored yet are kept", () => {
    const server = [bar("06:48", 1), bar("06:49", 2.5)];
    const local = [bar("06:48", 1), bar("06:49", 2), bar("06:50", 3)];
    expect(mergeRows(server, local)).toEqual([bar("06:48", 1), bar("06:49", 2.5), bar("06:50", 3)]);
    expect(mergeRows([], local)).toEqual(local);
  });

  it("after an hour away the chart gets every minute back, not one bar jumping from the old time to now", () => {
    const seen = [bar("06:48", 1), bar("06:49", 2)];
    const server = Array.from({ length: 76 }, (_, i) => ({ ...bar("06:48", 1), time: t("06:48") + i * 60_000 })); // 06:48 … 08:03
    const rows = withLive(mergeRows(server, seen), "1min", 5, t("08:05") + 20_000);
    const gaps = rows.slice(1).filter((r, i) => r.time - rows[i].time !== 60_000).map((r) => new Date(r.time).toISOString());
    expect(gaps).toEqual([new Date(t("08:05")).toISOString()]); // only 08:04, not yet stored, is missing until the next resync
    expect(rows.at(-1)).toMatchObject({ time: t("08:05"), close: 5 });
  });
});
