import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { isQuiet, quietForChat, quietForUser, saveQuietHours } from "@/lib/quiet";
import { resetDb } from "./helpers/db";
import { makeUser } from "./helpers/users";

const ub = (hhmm: string) => new Date(`2026-11-24T${hhmm}:00+08:00`);

test("quiet hours are in the user's own time zone and may run past midnight", () => {
  const night = { quietFrom: 23, quietTo: 7 };
  expect(isQuiet(night, "Asia/Ulaanbaatar", ub("23:00"))).toBe(true);
  expect(isQuiet(night, "Asia/Ulaanbaatar", ub("03:30"))).toBe(true);
  expect(isQuiet(night, "Asia/Ulaanbaatar", ub("06:59"))).toBe(true);
  expect(isQuiet(night, "Asia/Ulaanbaatar", ub("07:00"))).toBe(false);
  expect(isQuiet(night, "Asia/Ulaanbaatar", ub("22:59"))).toBe(false);
  expect(isQuiet({ quietFrom: 12, quietTo: 14 }, "Asia/Ulaanbaatar", ub("13:00"))).toBe(true);
  expect(isQuiet({ quietFrom: 12, quietTo: 14 }, "Asia/Ulaanbaatar", ub("14:00"))).toBe(false);
  // 23:00 in Ulaanbaatar is 16:00 in Berlin (winter): not quiet for someone set to Berlin
  expect(isQuiet(night, "Europe/Berlin", ub("23:00"))).toBe(false);
  expect(isQuiet({ quietFrom: null, quietTo: null }, "Asia/Ulaanbaatar", ub("03:00"))).toBe(false);
  expect(isQuiet({ quietFrom: 5, quietTo: 5 }, "Asia/Ulaanbaatar", ub("05:00"))).toBe(false); // an empty range
});

describe("stored", () => {
  beforeEach(resetDb);
  test("saved, checked by chat and by user, and turned off again", async () => {
    const u = await makeUser("q@x.mn");
    await db.execute(sql`UPDATE users SET telegram_chat_id = '77' WHERE id = ${u.id}`);
    expect(await saveQuietHours(u.id, { on: true, from: 23, to: 7 })).toEqual({});
    expect(await quietForChat("77", ub("02:00"))).toBe(true);
    expect(await quietForUser(u.id, ub("02:00"))).toBe(true);
    expect(await quietForUser(u.id, ub("12:00"))).toBe(false);
    expect(await quietForChat("unknown", ub("02:00"))).toBe(false);
    expect(await saveQuietHours(u.id, { on: true, from: 24, to: 7 })).toEqual({ error: "hours" });
    expect(await saveQuietHours(u.id, { on: false, from: 23, to: 7 })).toEqual({});
    expect(await quietForUser(u.id, ub("02:00"))).toBe(false);
  });
});
