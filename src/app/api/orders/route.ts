import { NextRequest, NextResponse } from "next/server";
import { checkoutOrder } from "@/lib/services/orderService";
import { getTodaySlots } from "@/lib/services/slotService";
import { processExpiredOrders } from "@/lib/services/expiryService";
import { checkStoreOpen } from "@/lib/store";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";
import { normalizePhone } from "@/lib/format";
import { checkoutPayloadSchema } from "@/lib/validation";

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);

    // 1. Rate limit per IP: max 5/min
    const ipLimit = checkRateLimit({
      key: `orders:ip:${ip}`,
      limit: 5,
      windowMs: 60 * 1000,
    });
    if (!ipLimit.allowed) {
      return rateLimitResponse(
        "Terlalu banyak permintaan pemesanan dari perangkat Anda. Silakan tunggu 1 menit.",
        ipLimit.resetInSeconds
      );
    }

    const rawBody = await req.json().catch(() => null);
    const parsed = checkoutPayloadSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: parsed.error.errors[0]?.message || "Data pesanan tidak valid",
          },
        },
        { status: 400 }
      );
    }

    const body = parsed.data;

    // 2. Rate limit per phone: max 5/min
    const cleanPhone = normalizePhone(body.customerPhone) || body.customerPhone;
    const phoneLimit = checkRateLimit({
      key: `orders:phone:${cleanPhone}`,
      limit: 5,
      windowMs: 60 * 1000,
    });
    if (!phoneLimit.allowed) {
      return rateLimitResponse(
        "Terlalu banyak pesanan untuk nomor WhatsApp ini dalam waktu singkat. Silakan tunggu 1 menit.",
        phoneLimit.resetInSeconds
      );
    }

    // 3. Enforce store operational hours at API boundary
    const storeStatus = await checkStoreOpen();
    if (!storeStatus.isOpen) {
      return NextResponse.json(
        {
          error: {
            code: "STORE_CLOSED",
            message: storeStatus.message,
          },
        },
        { status: 400 }
      );
    }

    // 4. Release expired orders & verify pickupSlotIso matches a valid, non-past today slot
    await processExpiredOrders();
    const slotsData = await getTodaySlots();
    const requestedSlotMs = new Date(body.pickupSlotIso).getTime();
    const matchedSlot = slotsData.slots.find(
      (s) => new Date(s.slotStartIso).getTime() === requestedSlotMs
    );

    if (!matchedSlot) {
      return NextResponse.json(
        {
          error: {
            code: "INVALID_SLOT",
            message: "Slot waktu pengambilan tidak valid untuk jadwal hari ini.",
          },
        },
        { status: 400 }
      );
    }

    if (matchedSlot.isPast) {
      return NextResponse.json(
        {
          error: {
            code: "SLOT_EXPIRED",
            message: "Slot waktu pengambilan yang dipilih sudah terlewat. Silakan pilih slot lain.",
          },
        },
        { status: 400 }
      );
    }

    const result = await checkoutOrder({
      ...body,
      pickupSlotIso: matchedSlot.slotStartIso,
    });

    return NextResponse.json({ ok: true, order: result }, { status: 201 });
  } catch (error: unknown) {
    console.error("Checkout error:", error);
    const isPrismaError =
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      typeof (error as { code?: unknown }).code === "string" &&
      (error as { code: string }).code.startsWith("P");

    const message =
      !isPrismaError && error instanceof Error && error.message
        ? error.message
        : "Gagal memproses pesanan. Silakan coba lagi.";

    return NextResponse.json(
      {
        error: {
          code: "CHECKOUT_FAILED",
          message,
        },
      },
      { status: isPrismaError ? 500 : 400 }
    );
  }
}
