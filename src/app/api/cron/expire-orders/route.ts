import { NextRequest, NextResponse } from "next/server";
import { processExpiredOrders } from "@/lib/services/expiryService";
import { timingSafeCompare } from "@/lib/validation";

export const dynamic = "force-dynamic";

async function handleExpireOrders(req: NextRequest) {
  try {
    const authHeader = req.headers.get("authorization") || "";
    const cronSecret = process.env.CRON_SECRET?.trim();

    if (!cronSecret) {
      console.error("[CRON] CRON_SECRET is not configured in environment variables.");
      return NextResponse.json(
        { error: { code: "SERVER_MISCONFIGURED", message: "CRON_SECRET belum dikonfigurasi" } },
        { status: 500 }
      );
    }

    const expectedHeader = `Bearer ${cronSecret}`;
    if (!timingSafeCompare(authHeader, expectedHeader)) {
      return NextResponse.json(
        { error: { code: "UNAUTHORIZED", message: "Token otorisasi cron tidak valid" } },
        { status: 401 }
      );
    }

    const result = await processExpiredOrders();

    return NextResponse.json({
      ok: true,
      expired: result.expiredCount,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error("[CRON] Error executing expire-orders:", error);
    return NextResponse.json(
      { error: { code: "CRON_FAILED", message: "Gagal memproses kedaluwarsa pesanan" } },
      { status: 500 }
    );
  }
}

export async function GET(req: NextRequest) {
  return handleExpireOrders(req);
}

export async function POST(req: NextRequest) {
  return handleExpireOrders(req);
}
