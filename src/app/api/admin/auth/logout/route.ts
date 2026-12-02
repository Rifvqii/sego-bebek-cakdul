import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";

export async function POST() {
  try {
    const session = await getSession();
    session.destroy();
    return NextResponse.json({ ok: true, message: "Berhasil keluar" });
  } catch (error) {
    console.error("Logout error:", error);
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Gagal memproses logout" } },
      { status: 500 }
    );
  }
}
