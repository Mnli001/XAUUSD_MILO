import "./i18n.server";
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";
import { gzipSync, gunzipSync } from "node:zlib";
import { and, eq, isNotNull, sql } from "drizzle-orm";
import { db, schema } from "./db";
import { sendDocument } from "./telegram";
import { prefsOf } from "./prefsDb";
import { viewer } from "./viewer";

/**
 * The daily database backup. Every table in the public schema is written out as JSON (by Postgres itself, so types
 * round-trip exactly through json_populate_recordset), gzipped, encrypted when BACKUP_KEY is set, and sent to the
 * admins on Telegram as a file. Left out: what can be fetched again or is thrown away anyway (BACKUP_SKIP).
 * scripts/restore.ts puts a file back.
 */
export const BACKUP_SKIP = ["candles", "live_ticks", "rate_limits", "password_resets"];
/** Telegram takes files up to 50 MB from bots. */
export const BACKUP_MAX_BYTES = 49 * 1024 * 1024;
const MAGIC = Buffer.from("XAUB1");

export type Backup = { format: "xau-backup"; version: 1; createdAt: string; migrations: number; tables: Record<string, Record<string, unknown>[]> };
export type BackupFile = { name: string; data: Buffer; encrypted: boolean; tables: number; rows: number };

type Exec = Pick<typeof db, "execute">;
const rowsOf = async <T,>(x: Exec, q: ReturnType<typeof sql>) => (await x.execute(q)).rows as T[];

async function publicTables(x: Exec): Promise<string[]> {
  return (await rowsOf<{ t: string }>(x, sql`SELECT table_name AS t FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY table_name`)).map((r) => r.t);
}
async function migrationCount(x: Exec): Promise<number> {
  try { return Number((await rowsOf<{ n: string }>(x, sql`SELECT count(*) AS n FROM drizzle.__drizzle_migrations`))[0].n); } catch { return 0; }
}

function seal(plain: Buffer, key: string): Buffer {
  const salt = randomBytes(16), iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", scryptSync(key, salt, 32), iv);
  const body = Buffer.concat([c.update(plain), c.final()]);
  return Buffer.concat([MAGIC, salt, iv, c.getAuthTag(), body]);
}
function unseal(data: Buffer, key: string): Buffer {
  const salt = data.subarray(5, 21), iv = data.subarray(21, 33), tag = data.subarray(33, 49);
  const d = createDecipheriv("aes-256-gcm", scryptSync(key, salt, 32), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(data.subarray(49)), d.final()]);
}

/** Writes the backup file. `key` (default BACKUP_KEY) encrypts it. */
export async function createBackup(now: Date, opts: { key?: string } = {}): Promise<BackupFile> {
  const key = opts.key ?? process.env.BACKUP_KEY ?? "";
  const tables: Backup["tables"] = {};
  let rows = 0;
  for (const t of (await publicTables(db)).filter((t) => !BACKUP_SKIP.includes(t))) {
    const [{ j }] = await rowsOf<{ j: string }>(db, sql`SELECT coalesce(json_agg(x), '[]'::json)::text AS j FROM ${sql.identifier(t)} x`);
    tables[t] = JSON.parse(j);
    rows += tables[t].length;
  }
  const b: Backup = { format: "xau-backup", version: 1, createdAt: now.toISOString(), migrations: await migrationCount(db), tables };
  const gz = gzipSync(Buffer.from(JSON.stringify(b)), { level: 9 });
  const day = now.toISOString().slice(0, 10);
  return key
    ? { name: `xau-backup-${day}.json.gz.enc`, data: seal(gz, key), encrypted: true, tables: Object.keys(tables).length, rows }
    : { name: `xau-backup-${day}.json.gz`, data: gz, encrypted: false, tables: Object.keys(tables).length, rows };
}

/** Opens a backup file (decrypting it with `key` when it is encrypted) and checks that it is one. */
export async function readBackup(file: { data: Buffer }, key = process.env.BACKUP_KEY ?? ""): Promise<Backup> {
  let gz = file.data;
  if (gz.subarray(0, 5).equals(MAGIC)) {
    if (!key) throw new Error("this backup is encrypted: give its key (BACKUP_KEY)");
    gz = unseal(gz, key);
  }
  const b = JSON.parse(gunzipSync(gz).toString("utf8")) as Backup;
  if (b?.format !== "xau-backup" || b.version !== 1 || typeof b.tables !== "object") throw new Error("not an XAU Analytics backup");
  return b;
}

/** The tables in an order that inserts parents before the rows that point at them. */
async function insertOrder(x: Exec, tables: string[]): Promise<string[]> {
  const fks = await rowsOf<{ child: string; parent: string }>(x, sql`
    SELECT c.conrelid::regclass::text AS child, c.confrelid::regclass::text AS parent
    FROM pg_constraint c JOIN pg_namespace n ON n.oid = c.connamespace
    WHERE c.contype = 'f' AND n.nspname = 'public'`);
  const strip = (s: string) => s.replace(/^public\./, "").replace(/"/g, "");
  const parents = new Map(tables.map((t) => [t, new Set<string>()]));
  for (const f of fks) {
    const child = strip(f.child), parent = strip(f.parent);
    if (child !== parent && parents.has(child) && parents.has(parent)) parents.get(child)!.add(parent);
  }
  const out: string[] = [];
  while (parents.size) {
    const ready = [...parents].filter(([, p]) => [...p].every((q) => !parents.has(q))).map(([t]) => t);
    if (!ready.length) throw new Error("circular foreign keys between tables");
    for (const t of ready.sort()) { out.push(t); parents.delete(t); }
  }
  return out;
}

/**
 * Puts a backup back, in one transaction: the backed-up tables are emptied and refilled, and the id sequences moved
 * past the restored rows. The database must already have the schema (migrations) the backup was made with, or newer.
 */
export async function restoreBackup(b: Backup): Promise<{ tables: number; rows: number }> {
  if ((await migrationCount(db)) < b.migrations) throw new Error("the database is older than the backup: run the migrations first (npm run db:deploy)");
  const existing = new Set(await publicTables(db));
  const names = Object.keys(b.tables);
  const missing = names.filter((t) => !existing.has(t));
  if (missing.length) throw new Error(`tables missing in this database: ${missing.join(", ")}`);
  return db.transaction(async (tx) => {
    await tx.execute(sql`TRUNCATE ${sql.join(names.map((t) => sql.identifier(t)), sql`, `)} CASCADE`);
    let rows = 0;
    for (const t of await insertOrder(tx, names)) {
      const data = b.tables[t];
      if (!data.length) continue;
      const cols = (await rowsOf<{ c: string }>(tx, sql`SELECT column_name AS c FROM information_schema.columns WHERE table_schema = 'public' AND table_name = ${t}`)).map((r) => r.c);
      const keep = cols.filter((c) => c in data[0]); // a column added since the backup keeps its default
      const list = sql.join(keep.map((c) => sql.identifier(c)), sql`, `);
      await tx.execute(sql`INSERT INTO ${sql.identifier(t)} (${list}) SELECT ${list} FROM json_populate_recordset(null::${sql.identifier(t)}, ${JSON.stringify(data)}::json)`);
      rows += data.length;
    }
    const seqs = await rowsOf<{ t: string; c: string; d: string }>(tx, sql`SELECT table_name AS t, column_name AS c, column_default AS d FROM information_schema.columns WHERE table_schema = 'public' AND column_default LIKE 'nextval(%'`);
    for (const s of seqs.filter((s) => names.includes(s.t))) {
      const seq = /nextval\('([^']+)'/.exec(s.d)?.[1];
      if (!seq) continue;
      const [{ m }] = await rowsOf<{ m: string | null }>(tx, sql`SELECT max(${sql.identifier(s.c)})::text AS m FROM ${sql.identifier(s.t)}`);
      if (m !== null) await tx.execute(sql`SELECT setval(${seq}::regclass, ${m}::bigint, true)`);
    }
    return { tables: names.length, rows };
  });
}

const mb = (n: number) => `${(n / 1024 / 1024).toFixed(1)} MB`;

/** Makes the day's backup and sends it to every admin with Telegram linked. Returns to how many it went. */
export async function sendDailyBackup(now: Date, deps: { sendFile?: (chat: string, data: Buffer, name: string, caption: string) => Promise<boolean> } = {}): Promise<number> {
  const sendFile = deps.sendFile ?? sendDocument;
  const file = await createBackup(now);
  if (file.data.length > BACKUP_MAX_BYTES) throw new Error(`backup is ${mb(file.data.length)}, over Telegram's limit`);
  const admins = await db.select().from(schema.users).where(and(eq(schema.users.role, "ADMIN"), isNotNull(schema.users.telegramChatId)));
  let n = 0;
  for (const a of admins) {
    const { t } = viewer(prefsOf(a));
    const caption = t(
      `💾 <b>Баазын өдөр тутмын нөөц</b> · ${now.toISOString().slice(0, 10)}\n${file.tables} хүснэгт · ${file.rows} мөр · ${mb(file.data.length)}${file.encrypted ? " · шифрлэсэн" : "\n⚠️ Шифрлээгүй: Railway-д BACKUP_KEY тохируулна уу."}\nСэргээх (restore): <code>npx tsx scripts/restore.ts ${file.name}</code>`,
      `💾 <b>Daily database backup</b> · ${now.toISOString().slice(0, 10)}\n${file.tables} tables · ${file.rows} rows · ${mb(file.data.length)}${file.encrypted ? " · encrypted" : "\n⚠️ Not encrypted: set BACKUP_KEY on Railway."}\nTo restore: <code>npx tsx scripts/restore.ts ${file.name}</code>`,
    );
    if (await sendFile(a.telegramChatId!, file.data, file.name, caption).catch(() => false)) n++;
  }
  return n;
}
