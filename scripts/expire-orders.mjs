/**
 * Sego Bebek Cak Dul - Order Expiry Scheduler
 * 
 * Usage:
 *   node scripts/expire-orders.mjs         # Run continuous cron every 1 minute
 *   node scripts/expire-orders.mjs --once  # Run once (ideal for Windows Task Scheduler)
 */

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import cron from "node-cron";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, "..");

// Simple .env parser to ensure variables are available even if not preloaded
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

const appUrl = (process.env.APP_BASE_URL || "http://localhost:3000").replace(/\/$/, "");
const cronSecret = process.env.CRON_SECRET || "";

if (!cronSecret) {
  console.warn("⚠️  PERINGATAN: CRON_SECRET tidak terdefinisi di file .env");
}

async function triggerExpireOrders() {
  const timestamp = new Date().toLocaleString("id-ID", { timeZone: "Asia/Jakarta" });
  const endpoint = `${appUrl}/api/cron/expire-orders`;

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${cronSecret}`,
        "Content-Type": "application/json",
      },
    });

    if (!res.ok) {
      const errorText = await res.text();
      console.error(`[${timestamp} WIB] [ERROR] Request gagal (${res.status}): ${errorText}`);
      return false;
    }

    const data = await res.json();
    console.log(
      `[${timestamp} WIB] [OK] Memproses pesanan kedaluwarsa. Jumlah dibatalkan: ${data.expired || 0}`
    );
    return true;
  } catch (err) {
    console.error(
      `[${timestamp} WIB] [GAGAL] Tidak dapat terhubung ke server web di ${endpoint}. Pesan: ${err.message}`
    );
    return false;
  }
}

const isOneShot = process.argv.includes("--once") || process.argv.includes("-1");

if (isOneShot) {
  console.log("Menjalankan expire-orders dalam mode one-shot (Windows Task Scheduler)...");
  triggerExpireOrders().then((success) => {
    process.exit(success ? 0 : 1);
  });
} else {
  console.log("=================================================");
  console.log("  Sego Bebek Cak Dul - Order Expiry Service");
  console.log("  Jadwal: Berjalan setiap 1 menit (* * * * *)");
  console.log(`  Target: ${appUrl}/api/cron/expire-orders`);
  console.log("  Tekan Ctrl+C untuk menghentikan");
  console.log("=================================================");

  // Run once immediately on start
  triggerExpireOrders();

  // Schedule every 1 minute
  cron.schedule("* * * * *", () => {
    triggerExpireOrders();
  });
}
