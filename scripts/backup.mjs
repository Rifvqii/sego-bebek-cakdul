/**
 * Sego Bebek Cak Dul - Database Backup Script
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

// 1. Load Environment Variables from .env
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

// 2. Parse DATABASE_URL
// Format: mysql://USER:PASSWORD@HOST:PORT/DATABASE
const dbUrl = process.env.DATABASE_URL || "mysql://root:@127.0.0.1:3306/sego_bebek_cak_dul";
let dbUser = "root";
let dbPass = "";
let dbHost = "127.0.0.1";
let dbPort = "3306";
let dbName = "sego_bebek_cak_dul";

try {
  const parsed = new URL(dbUrl);
  dbUser = parsed.username || "root";
  dbPass = parsed.password || "";
  dbHost = parsed.hostname || "127.0.0.1";
  dbPort = parsed.port || "3306";
  dbName = parsed.pathname.replace(/^\//, "") || "sego_bebek_cak_dul";
} catch {
  console.warn("⚠️  Gagal mem-parsing DATABASE_URL secara URL standar, menggunakan default fallback.");
}

// 3. Locate mysqldump.exe
function findMysqldumpPath() {
  // Check explicit override
  if (process.env.MYSQLDUMP_PATH && fs.existsSync(process.env.MYSQLDUMP_PATH)) {
    return process.env.MYSQLDUMP_PATH;
  }

  // Check common Laragon paths
  const laragonMysqlBase = "C:\\laragon\\bin\\mysql";
  if (fs.existsSync(laragonMysqlBase)) {
    const dirs = fs.readdirSync(laragonMysqlBase);
    for (const d of dirs) {
      const candidate = path.join(laragonMysqlBase, d, "bin", "mysqldump.exe");
      if (fs.existsSync(candidate)) {
        return candidate;
      }
    }
  }

  // Fallback to command in system PATH
  return "mysqldump";
}

const mysqldumpExe = findMysqldumpPath();
console.log(`[BACKUP] Menggunakan binary: ${mysqldumpExe}`);

// 4. Ensure backups folder exists
const backupDir = path.join(rootDir, "backups");
if (!fs.existsSync(backupDir)) {
  fs.mkdirSync(backupDir, { recursive: true });
}

// 5. Generate formatted backup filename: sego_bebek_cak_dul_YYYY-MM-DD_HH-mm.sql
const now = new Date();
const year = now.getFullYear();
const month = String(now.getMonth() + 1).padStart(2, "0");
const day = String(now.getDate()).padStart(2, "0");
const hours = String(now.getHours()).padStart(2, "0");
const minutes = String(now.getMinutes()).padStart(2, "0");

const filename = `${dbName}_${year}-${month}-${day}_${hours}-${minutes}.sql`;
const destination = path.join(backupDir, filename);

console.log(`[BACKUP] Memulai pencadangan database '${dbName}' ke:`);
console.log(`         ${destination}`);

// 6. Build mysqldump arguments
const args = [
  `-h${dbHost}`,
  `-P${dbPort}`,
  `-u${dbUser}`,
  "--default-character-set=utf8mb4",
  "--single-transaction",
  "--routines",
  "--triggers",
];

if (dbPass) {
  args.push(`-p${dbPass}`);
}

args.push(dbName);

// 7. Execute mysqldump
const outStream = fs.createWriteStream(destination, { flags: "w", encoding: "utf8" });
const child = spawn(mysqldumpExe, args, { stdio: ["ignore", "pipe", "pipe"] });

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
    console.error(`❌ [GAGAL] mysqldump keluar dengan kode error ${code}`);
    if (stderrBuffer) {
      console.error("Detail error mysqldump:", stderrBuffer);
    }
    // Delete incomplete file if empty
    if (fs.existsSync(destination) && fs.statSync(destination).size === 0) {
      fs.unlinkSync(destination);
    }
    process.exit(1);
  }
});

child.on("error", (err) => {
  outStream.close();
  console.error(`❌ [GAGAL] Tidak dapat mengeksekusi '${mysqldumpExe}':`, err.message);
  process.exit(1);
});
