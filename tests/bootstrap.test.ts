import { vi } from "vitest";
import { db, schema } from "@/lib/db";
import { ensureAdmin, verifyCredentials } from "@/lib/users";
import { resetDb } from "./helpers/db";

beforeEach(resetDb);

test("ensureAdmin creates the admin once and never resets an existing password", async () => {
  expect(await ensureAdmin("Boss@x.mn", "first-password")).toBe("created");
  expect((await verifyCredentials("boss@x.mn", "first-password"))?.role).toBe("ADMIN");
  expect(await ensureAdmin("boss@x.mn", "another-password")).toBe("exists");
  expect(await verifyCredentials("boss@x.mn", "another-password")).toBeNull();
  expect(await ensureAdmin(undefined, "x")).toBe("skipped");
  expect(await ensureAdmin("short@x.mn", "short")).toBe("invalid");
});
test("an existing ordinary user with the admin email is NOT promoted (it may have been pre-registered by anyone)", async () => {
  await db.insert(schema.users).values({ email: "u@x.mn", name: "U", passwordHash: "hash" });
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  expect(await ensureAdmin("u@x.mn", "whatever-123")).toBe("conflict");
  expect(warn).toHaveBeenCalled();
  warn.mockRestore();
  const [u] = await db.select().from(schema.users);
  expect(u).toMatchObject({ role: "USER", passwordHash: "hash" });
});

