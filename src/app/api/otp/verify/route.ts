import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { verifyOtp } from "@/lib/services/otpService";
import { normalizePhone } from "@/lib/format";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";

const verifyOtpSchema = z.object({
  phone: z.string().trim().min(8, "Nomor WhatsApp wajib diisi").max(25),
  code: z.string().trim().regex(/^\d{6}$/, "Kode OTP harus terdiri dari 6 digit angka"),
});

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const ipLimit = checkRateLimit({
      key: `otp:verify:ip:${ip}`,
      limit: 10,
      windowMs: 5 * 60 * 1000,
    });
    if (!ipLimit.allowed) {
      return rateLimitResponse(
        "Terlalu banyak percobaan verifikasi OTP. Silakan tunggu beberapa menit.",
        ipLimit.resetInSeconds
      );
    }

    const rawBody = await req.json().catch(() => null);
    const parsed = verifyOtpSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: {
            code: "BAD_REQUEST",
            message:
              parsed.error.errors[0]?.message ||
              "Nomor WhatsApp dan kode OTP 6 digit wajib diisi",
          },
        },
        { status: 400 }
      );
    }

    const { phone, code } = parsed.data;
    const cleanPhone = normalizePhone(phone) || phone;

    const phoneLimit = checkRateLimit({
      key: `otp:verify:phone:${cleanPhone}`,
      limit: 6,
      windowMs: 5 * 60 * 1000,
    });
    if (!phoneLimit.allowed) {
      return rateLimitResponse(
        "Terlalu banyak percobaan verifikasi OTP untuk nomor ini. Silakan tunggu 5 menit.",
        phoneLimit.resetInSeconds
      );
    }

    const result = await verifyOtp(phone, code);
    return NextResponse.json(result);
  } catch (error: unknown) {
    const message =
      error instanceof Error && error.message
        ? error.message
        : "Gagal memverifikasi kode OTP";
    return NextResponse.json(
      {
        error: {
          code: "OTP_VERIFY_FAILED",
          message,
        },
      },
      { status: 400 }
    );
  }
}
