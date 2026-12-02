import { NextRequest, NextResponse } from "next/server";
import { verifyOtp } from "@/lib/services/otpService";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { phone, code } = body;

    if (!phone || !code) {
      return NextResponse.json(
        {
          error: {
            code: "BAD_REQUEST",
            message: "Nomor WhatsApp dan kode OTP 6 digit wajib diisi",
          },
        },
        { status: 400 }
      );
    }

    const result = await verifyOtp(phone, code);
    return NextResponse.json(result);
  } catch (error: any) {
    return NextResponse.json(
      {
        error: {
          code: "OTP_VERIFY_FAILED",
          message: error.message || "Gagal memverifikasi kode OTP",
        },
      },
      { status: 400 }
    );
  }
}
