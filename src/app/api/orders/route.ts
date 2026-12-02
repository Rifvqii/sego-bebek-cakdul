import { NextRequest, NextResponse } from "next/server";
import { checkoutOrder } from "@/lib/services/orderService";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";
import { normalizePhone } from "@/lib/format";

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);

    // 1. Rate limit per IP: max 5/min
    const ipLimit = checkRateLimit({
      key: `orders:ip:${ip}`,
      limit: 5,
      windowMs: 60 * 1000,
    });
    if (!ipLimit.allowed) {
      return rateLimitResponse(
        "Terlalu banyak permintaan pemesanan dari perangkat Anda. Silakan tunggu 1 menit.",
        ipLimit.resetInSeconds
      );
    }

    const body = await req.json();

    // 2. Rate limit per phone: max 5/min
    if (body.customerPhone) {
      const cleanPhone = normalizePhone(body.customerPhone) || body.customerPhone;
      const phoneLimit = checkRateLimit({
        key: `orders:phone:${cleanPhone}`,
        limit: 5,
        windowMs: 60 * 1000,
      });
      if (!phoneLimit.allowed) {
        return rateLimitResponse(
          "Terlalu banyak pesanan untuk nomor WhatsApp ini dalam waktu singkat. Silakan tunggu 1 menit.",
          phoneLimit.resetInSeconds
        );
      }
    }

    const result = await checkoutOrder(body);

    return NextResponse.json({ ok: true, order: result }, { status: 201 });
  } catch (error: any) {
    console.error("Checkout error:", error);
    return NextResponse.json(
      {
        error: {
          code: "CHECKOUT_FAILED",
          message: error.message || "Gagal memproses pesanan",
        },
      },
      { status: 400 }
    );
  }
}
