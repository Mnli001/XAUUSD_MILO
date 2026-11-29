import { sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { BACKUP_SKIP, createBackup, readBackup, restoreBackup, sendDailyBackup } from "@/lib/backup";
import { openDemoAccount } from "@/lib/demo/demo";
import { upsertCandles, SYMBOL } from "@/lib/ingest/prices";
import { resetDb } from "./helpers/db";
import { makeUser } from "./helpers/users";

const now = new Date("2026-11-24T00:01:00Z");

async function wipe() {
  await resetDb();
  await db.execute(sql`TRUNCATE app_state, user_avatars`);
}

async function sample() {
  const u = await makeUser("a@x.mn");
  await db.insert(schema.userAvatars).values({ userId: u.id, image: Buffer.from([0, 1, 2, 250, 255]), mime: "image/png" });
  const { account } = await openDemoAccount(u.id, { name: "Миний демо", balance: 10_000, leverage: 100, beginner: false }, now);
  await db.insert(schema.appState).values({ key: "k", value: "v", updatedAt: now });
  await upsertCandles(SYMBOL, "15min", [{ time: now, open: 1, high: 2, low: 0.5, close: 1.5 }]);
  return { u, account: account! };
}

beforeEach(wipe);

test("a backup restores every user table exactly, and leaves the price history out", async () => {
  const { u, account } = await sample();
  const file = await createBackup(now);
  await wipe();
  const r = await restoreBackup(await readBackup(file));
  expect(r.rows).toBeGreaterThanOrEqual(4);
  const [user] = await db.select().from(schema.users);
  expect(user).toMatchObject({ id: u.id, email: "a@x.mn" });
  const [av] = await db.select().from(schema.userAvatars);
  expect(Buffer.compare(av.image, Buffer.from([0, 1, 2, 250, 255]))).toBe(0);
  const [acct] = await db.select().from(schema.demoAccounts);
  expect(acct).toMatchObject({ id: account.id, name: "Миний демо", number: account.number, balance: account.balance });
  expect(acct.createdAt.getTime()).toBe(account.createdAt.getTime());
  expect(await db.select().from(schema.candles)).toHaveLength(0); // fetched again from the provider instead
  expect(BACKUP_SKIP).toContain("candles");
  // numbering carries on after the restored rows
  const { account: next } = await openDemoAccount(u.id, { name: "2", balance: 1000, leverage: 30, beginner: false }, now);
  expect(next!.number).toBeGreaterThan(account.number);
});

test("restoring replaces what is there, rather than mixing with it", async () => {
  await sample();
  const file = await createBackup(now);
  await makeUser("late@x.mn");
  await restoreBackup(await readBackup(file));
  expect((await db.select().from(schema.users)).map((x) => x.email)).toEqual(["a@x.mn"]);
});

test("with a key the file is encrypted, and only that key opens it", async () => {
  await sample();
  const file = await createBackup(now, { key: "correct horse battery staple" });
  expect(file.encrypted).toBe(true);
  expect(file.name).toMatch(/\.enc$/);
  expect(file.data.includes(Buffer.from("a@x.mn"))).toBe(false);
  await expect(readBackup(file, "wrong key")).rejects.toThrow();
  await expect(readBackup(file)).rejects.toThrow(/key/i);
  expect((await readBackup(file, "correct horse battery staple")).tables.users).toHaveLength(1);
});

test("something that is not a backup is refused", async () => {
  await expect(readBackup({ data: Buffer.from("hello") })).rejects.toThrow();
});

test("the daily backup goes to the admins on Telegram as a file", async () => {
  const admin = await makeUser("adm@x.mn", "ADMIN");
  await db.execute(sql`UPDATE users SET telegram_chat_id = '999' WHERE id = ${admin.id}`);
  const sent: { chat: string; name: string; bytes: number; caption: string }[] = [];
  const n = await sendDailyBackup(now, { sendFile: async (chat, data, name, caption) => { sent.push({ chat, name, bytes: data.length, caption }); return true; } });
  expect(n).toBe(1);
  expect(sent[0]).toMatchObject({ chat: "999" });
  expect(sent[0].name).toContain("2026-11-24");
  expect(sent[0].bytes).toBeGreaterThan(0);
  expect(sent[0].caption).toContain("restore");
});
