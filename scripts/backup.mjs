/**
 * Sego Bebek Cak Dul - Database Backup Script
 * Supports PostgreSQL / Supabase (pg_dump via DIRECT_URL or DATABASE_URL)
 * and legacy MySQL (mysqldump) safely using environment variables instead of CLI password flags.
 *
 * Usage:
 *   npm run db:backup
 *   node scripts/backup.mjs
 */

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { spawn } from "child_process";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, "..");

function loadEnv() {
  const envPath = path.join(rootDir, ".env");
  if (!fs.existsSync(envPath)) return;

  const content = fs.readFileSync(envPath, "utf-8");
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

loadEnv();

// Prefer DIRECT_URL for Supabase PostgreSQL (pg_dump requires direct/session connection, not PgBouncer transaction pooler)
const rawDbUrl = process.env.DIRECT_URL || process.env.DATABASE_URL || "";
if (!rawDbUrl) {
  console.error("❌ [GAGAL] DIRECT_URL atau DATABASE_URL belum dikonfigurasi di .env");
  process.exit(1);
}

let parsed;
try {
  parsed = new URL(rawDbUrl);
} catch {
  console.error("❌ [GAGAL] Format DIRECT_URL / DATABASE_URL tidak valid.");
  process.exit(1);
}

const protocol = parsed.protocol.toLowerCase();
const isPostgres = protocol === "postgresql:" || protocol === "postgres:";
const isMysql = protocol === "mysql:";

if (!isPostgres && !isMysql) {
  console.error(`❌ [GAGAL] Protokol database tidak didukung: ${protocol}`);
  process.exit(1);
}

const dbUser = decodeURIComponent(parsed.username || (isPostgres ? "postgres" : "root"));
const dbPass = decodeURIComponent(parsed.password || "");
const dbHost = parsed.hostname || "127.0.0.1";
const dbPort = parsed.port || (isPostgres ? "5432" : "3306");
const dbName = parsed.pathname.replace(/^\//, "") || "postgres";

const backupDir = path.join(rootDir, "backups");
if (!fs.existsSync(backupDir)) {
  fs.mkdirSync(backupDir, { recursive: true });
}

const now = new Date();
const pad = (n) => String(n).padStart(2, "0");
const timestamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}-${pad(now.getMinutes())}`;
const filename = `${dbName}_${timestamp}.sql`;
const destination = path.join(backupDir, filename);

function findMysqldumpPath() {
  if (process.env.MYSQLDUMP_PATH && fs.existsSync(process.env.MYSQLDUMP_PATH)) {
    return process.env.MYSQLDUMP_PATH;
  }
  const laragonMysqlBase = "C:\\laragon\\bin\\mysql";
  if (fs.existsSync(laragonMysqlBase)) {
    for (const d of fs.readdirSync(laragonMysqlBase)) {
      const candidate = path.join(laragonMysqlBase, d, "bin", "mysqldump.exe");
      if (fs.existsSync(candidate)) return candidate;
    }
  }
  return "mysqldump";
}

function findPgDumpPath() {
  if (process.env.PG_DUMP_PATH && fs.existsSync(process.env.PG_DUMP_PATH)) {
    return process.env.PG_DUMP_PATH;
  }
  return "pg_dump";
}

let binary;
let args;
const childEnv = { ...process.env };

if (isPostgres) {
  binary = findPgDumpPath();
  if (dbPass) {
    childEnv.PGPASSWORD = dbPass;
  }
  args = [
    "-h",
    dbHost,
    "-p",
    dbPort,
    "-U",
    dbUser,
    "-d",
    dbName,
    "--no-owner",
    "--no-privileges",
    "--format=plain",
  ];
} else {
  binary = findMysqldumpPath();
  if (dbPass) {
    childEnv.MYSQL_PWD = dbPass;
  }
  args = [
    `-h${dbHost}`,
    `-P${dbPort}`,
    `-u${dbUser}`,
    "--default-character-set=utf8mb4",
    "--single-transaction",
    "--routines",
    "--triggers",
    dbName,
  ];
}

console.log(`[BACKUP] Mode: ${isPostgres ? "PostgreSQL / Supabase" : "MySQL (Legacy)"}`);
console.log(`[BACKUP] Menggunakan binary: ${binary}`);
console.log(`[BACKUP] Target berkas: ${destination}`);

const outStream = fs.createWriteStream(destination, { flags: "w", encoding: "utf8" });
const child = spawn(binary, args, {
  stdio: ["ignore", "pipe", "pipe"],
  env: childEnv,
});

child.stdout.pipe(outStream);

let stderrBuffer = "";
child.stderr.on("data", (chunk) => {
  stderrBuffer += chunk.toString();
});

child.on("close", (code) => {
  outStream.close();
  if (code === 0) {
    const stats = fs.statSync(destination);
    const sizeKb = (stats.size / 1024).toFixed(2);
    console.log(`✅ [BERHASIL] Pencadangan selesai! Ukuran file: ${sizeKb} KB`);
  } else {
    console.error(`❌ [GAGAL] ${binary} keluar dengan kode error ${code}`);
    if (stderrBuffer) {
      console.error("Detail error:", stderrBuffer);
    }
    if (fs.existsSync(destination) && fs.statSync(destination).size === 0) {
      fs.unlinkSync(destination);
    }
    process.exit(1);
  }
});

child.on("error", (err) => {
  outStream.close();
  console.error(`❌ [GAGAL] Tidak dapat mengeksekusi '${binary}':`, err.message);
  if (isPostgres) {
    console.error(
      "Pastikan PostgreSQL Client Tools (pg_dump) terpasang di PATH atau set PG_DUMP_PATH di .env."
    );
  }
  process.exit(1);
});
