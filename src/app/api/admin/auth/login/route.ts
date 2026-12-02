import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import prisma from "@/lib/db";
import { getSession } from "@/lib/session";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";

const loginSchema = z.object({
  email: z.string().email("Format email tidak valid"),
  password: z.string().min(1, "Kata sandi wajib diisi"),
});

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);

    // Rate limit login attempts: max 10/min per IP
    const limitResult = checkRateLimit({
      key: `login:ip:${ip}`,
      limit: 10,
      windowMs: 60 * 1000,
    });
    if (!limitResult.allowed) {
      return rateLimitResponse(
        "Terlalu banyak percobaan masuk dari IP ini. Silakan tunggu 1 menit sebelum mencoba kembali.",
        limitResult.resetInSeconds
      );
    }
    const body = await req.json();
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
    const user = await prisma.user.findUnique({
      where: { email },
    });

    if (!user) {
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

    const isMatch = await bcrypt.compare(parsed.data.password, user.passwordHash);
    if (!isMatch) {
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
