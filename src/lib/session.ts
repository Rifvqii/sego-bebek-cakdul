import { getIronSession, SessionOptions } from "iron-session";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

export const ADMIN_SESSION_COOKIE_NAME = "cakdul_admin_session";

const DEV_FALLBACK_SECRET =
  "dev-only-cakdul-session-secret-not-for-production-32chars!";

const KNOWN_WEAK_SECRETS = new Set([
  "",
  "ganti-dengan-string-acak-panjang-min-32-karakter",
  "cakdul-session-secret-must-be-at-least-32-chars-long!",
]);

function resolveSessionSecret(): string {
  const secret = process.env.SESSION_SECRET?.trim() || "";

  if (process.env.NODE_ENV === "production") {
    if (!secret || secret.length < 32 || KNOWN_WEAK_SECRETS.has(secret)) {
      throw new Error(
        "SESSION_SECRET wajib dikonfigurasi di production dengan string acak kuat minimal 32 karakter."
      );
    }
    return secret;
  }

  return secret.length >= 32 ? secret : DEV_FALLBACK_SECRET;
}

export interface SessionData {
  isLoggedIn: boolean;
  adminId?: string;
  email?: string;
  name?: string;
}

export const defaultSession: SessionData = {
  isLoggedIn: false,
};

export function getSessionOptions(): SessionOptions {
  return {
    password: resolveSessionSecret(),
    cookieName: ADMIN_SESSION_COOKIE_NAME,
    cookieOptions: {
      secure: process.env.NODE_ENV === "production",
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7, // 7 days
    },
  };
}

export async function getSession() {
  const cookieStore = cookies();
  return getIronSession<SessionData>(cookieStore, getSessionOptions());
}

/**
 * Guard helper for all /api/admin/* routes to enforce authenticated admin session
 */
export async function requireAdminSession() {
  const session = await getSession();
  if (!session.isLoggedIn || !session.adminId) {
    return {
      session: null,
      errorResponse: NextResponse.json(
        { error: { code: "UNAUTHORIZED", message: "Sesi admin tidak valid" } },
        { status: 401 }
      ),
    };
  }
  return { session, errorResponse: null };
}
