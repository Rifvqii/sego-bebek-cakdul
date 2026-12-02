import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import prisma from "@/lib/db";
import { getSession } from "@/lib/session";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";

// Dummy bcrypt hash used when email is not found to equalize login response timing
const DUMMY_BCRYPT_HASH =
  "$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy";

const loginSchema = z.object({
  email: z.string().email("Format email tidak valid").max(150),
  password: z.string().min(1, "Kata sandi wajib diisi").max(128),
});

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);

    // Rate limit login attempts: max 10/min per IP
    const ipLimit = checkRateLimit({
      key: `login:ip:${ip}`,
      limit: 10,
      windowMs: 60 * 1000,
    });
    if (!ipLimit.allowed) {
      return rateLimitResponse(
        "Terlalu banyak percobaan masuk dari IP ini. Silakan tunggu 1 menit sebelum mencoba kembali.",
        ipLimit.resetInSeconds
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = loginSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: parsed.error.errors[0]?.message || "Input tidak valid",
          },
        },
        { status: 400 }
      );
    }

    const email = parsed.data.email.toLowerCase().trim();

    // Secondary rate limit per email account: max 10/5min
    const emailLimit = checkRateLimit({
      key: `login:email:${email}`,
      limit: 10,
      windowMs: 5 * 60 * 1000,
    });
    if (!emailLimit.allowed) {
      return rateLimitResponse(
        "Terlalu banyak percobaan masuk untuk akun ini. Silakan tunggu beberapa menit.",
        emailLimit.resetInSeconds
      );
    }

    const user = await prisma.user.findUnique({
      where: { email },
    });

    const hashToCompare = user ? user.passwordHash : DUMMY_BCRYPT_HASH;
    const isMatch = await bcrypt.compare(parsed.data.password, hashToCompare);

    if (!user || !isMatch) {
      return NextResponse.json(
        {
          error: {
            code: "AUTH_FAILED",
            message: "Email atau kata sandi salah",
          },
        },
        { status: 401 }
      );
    }

    const session = await getSession();
    session.isLoggedIn = true;
    session.adminId = user.id;
    session.email = user.email;
    session.name = user.name;
    await session.save();

    return NextResponse.json({
      ok: true,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
      },
    });
  } catch (error) {
    console.error("Login error:", error);
    return NextResponse.json(
      {
        error: {
          code: "INTERNAL_ERROR",
          message: "Terjadi kesalahan pada server saat login",
        },
      },
      { status: 500 }
    );
  }
}
