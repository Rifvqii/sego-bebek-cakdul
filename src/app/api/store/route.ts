import { NextResponse } from "next/server";
import { checkStoreOpen } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const status = await checkStoreOpen();
    return NextResponse.json(status);
  } catch (error) {
    console.error("Error fetching store status:", error);
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Gagal memuat status toko" } },
      { status: 500 }
    );
  }
}
