import { inWeekendGap } from "@/lib/ingest/prices";

const H = 36e5;
const at = (iso: string) => new Date(iso);

test("bars wholly inside Friday 22:00 → Sunday 22:00 UTC are weekend bars; bars that touch trading hours stay", () => {
  // 2026-11-27 is a Friday, 2026-11-29 a Sunday.
  expect(inWeekendGap(at("2026-11-27T21:00:00Z"), H)).toBe(false); // Friday's last trading hour
  expect(inWeekendGap(at("2026-11-27T22:00:00Z"), H)).toBe(true);
  expect(inWeekendGap(at("2026-11-28T12:00:00Z"), H)).toBe(true); // Saturday
  expect(inWeekendGap(at("2026-11-29T21:45:00Z"), 15 * 6e4)).toBe(true);
  expect(inWeekendGap(at("2026-11-29T22:00:00Z"), H)).toBe(false); // the Sunday open
  expect(inWeekendGap(at("2026-11-29T20:00:00Z"), 4 * H)).toBe(false); // a 4-hour bar that reaches the open
  expect(inWeekendGap(at("2026-11-28T00:00:00Z"), 24 * H)).toBe(true); // Saturday's daily bar
  expect(inWeekendGap(at("2026-11-29T00:00:00Z"), 24 * H)).toBe(false); // Sunday's daily bar holds the open
  expect(inWeekendGap(at("2026-11-30T10:00:00Z"), H)).toBe(false); // Monday
  expect(inWeekendGap(at("2026-11-26T23:00:00Z"), H)).toBe(false); // Thursday night
});
