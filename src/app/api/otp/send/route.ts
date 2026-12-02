import { NextRequest, NextResponse } from "next/server";
import { generateAndSendOtp } from "@/lib/services/otpService";
import { normalizePhone } from "@/lib/format";
import { checkRateLimit, rateLimitResponse } from "@/lib/rateLimit";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { phone, customerName } = body;

    if (!phone) {
      return NextResponse.json(
        { error: { code: "BAD_REQUEST", message: "Nomor WhatsApp wajib diisi" } },
        { status: 400 }
      );
    }

    const cleanPhone = normalizePhone(phone) || phone;

    // Rate limit OTP send: max 3 requests per 5 minutes per phone
    const otpLimit = checkRateLimit({
      key: `otp:send:${cleanPhone}`,
      limit: 3,
      windowMs: 5 * 60 * 1000,
    });
    if (!otpLimit.allowed) {
      return rateLimitResponse(
        "Terlalu banyak permintaan kode OTP untuk nomor ini. Silakan tunggu 5 menit sebelum meminta kode baru.",
        otpLimit.resetInSeconds
      );
    }

    const result = await generateAndSendOtp(phone, customerName);
    return NextResponse.json(result);
  } catch (error: any) {
    return NextResponse.json(
      {
        error: {
          code: "OTP_SEND_FAILED",
          message: error.message || "Gagal mengirimkan kode verifikasi OTP",
        },
      },
      { status: 400 }
    );
  }
}
