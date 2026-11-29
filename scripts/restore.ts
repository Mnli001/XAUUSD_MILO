/**
 * Puts a daily backup (the file the bot sends on Telegram) back into a database.
 *
 *   DATABASE_URL=<database> BACKUP_KEY=<key, if encrypted> npx tsx scripts/restore.ts xau-backup-2026-11-24.json.gz.enc
 *
 * The database must have the schema first (npm run db:deploy). Every table in the backup is emptied and refilled in
 * one transaction, so a failed restore changes nothing. Add --yes to skip the question.
 * The price history is not in the backup: the scheduler loads it again on its first start (about five minutes).
 */
import { readFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { readBackup, restoreBackup } from "../src/lib/backup";
import { closeDb } from "../src/lib/db";

async function main() {
  const path = process.argv.slice(2).find((a) => !a.startsWith("--"));
  if (!path || !process.env.DATABASE_URL) throw new Error("usage: DATABASE_URL=… [BACKUP_KEY=…] npx tsx scripts/restore.ts <backup file> [--yes]");
  const b = await readBackup({ data: readFileSync(path) });
  const rows = Object.values(b.tables).reduce((n, t) => n + t.length, 0);
  const host = new URL(process.env.DATABASE_URL).host;
  console.log(`Backup of ${b.createdAt}: ${Object.keys(b.tables).length} tables, ${rows} rows.`);
  if (!process.argv.includes("--yes")) {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    const a = await rl.question(`This REPLACES those tables in ${host}. Type "restore" to go on: `);
    rl.close();
    if (a.trim() !== "restore") { console.log("Stopped, nothing changed."); return; }
  }
  const r = await restoreBackup(b);
  console.log(`Restored ${r.rows} rows into ${r.tables} tables.`);
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exitCode = 1; }).finally(() => closeDb());
