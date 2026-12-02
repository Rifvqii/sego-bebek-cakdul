import { NextResponse } from "next/server";
import { getTodaySlots } from "@/lib/services/slotService";
import { processExpiredOrders } from "@/lib/services/expiryService";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    // Lazy expiry check on slot retrieval so freed slots are immediately available
    await processExpiredOrders();

    const slotsData = await getTodaySlots();
    return NextResponse.json(slotsData);
  } catch (error) {
    console.error("Error fetching slots:", error);
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Gagal memuat slot waktu" } },
      { status: 500 }
    );
  }
}
