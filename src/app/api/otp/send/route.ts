import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { generateAndSendOtp } from "@/lib/services/otpService";
import { normalizePhone } from "@/lib/format";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";

const sendOtpSchema = z.object({
  phone: z.string().trim().min(8, "Nomor WhatsApp wajib diisi").max(25),
  customerName: z.string().trim().max(100).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);

    // Rate limit per IP to mitigate WA/SMS pumping attacks across arbitrary numbers
    const ipLimit = checkRateLimit({
      key: `otp:send:ip:${ip}`,
      limit: 5,
      windowMs: 5 * 60 * 1000,
    });
    if (!ipLimit.allowed) {
      return rateLimitResponse(
        "Terlalu banyak permintaan kode OTP dari perangkat ini. Silakan tunggu 5 menit.",
        ipLimit.resetInSeconds
      );
    }

    const rawBody = await req.json().catch(() => null);
    const parsed = sendOtpSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: {
            code: "BAD_REQUEST",
            message: parsed.error.errors[0]?.message || "Nomor WhatsApp wajib diisi",
          },
        },
        { status: 400 }
      );
    }

    const { phone, customerName } = parsed.data;
    const cleanPhone = normalizePhone(phone) || phone;

    // Rate limit OTP send: max 3 requests per 5 minutes per phone
    const otpLimit = checkRateLimit({
      key: `otp:send:phone:${cleanPhone}`,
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
  } catch (error: unknown) {
    const message =
      error instanceof Error && error.message
        ? error.message
        : "Gagal mengirimkan kode verifikasi OTP";
    return NextResponse.json(
      {
        error: {
          code: "OTP_SEND_FAILED",
          message,
        },
      },
      { status: 400 }
    );
  }
}
