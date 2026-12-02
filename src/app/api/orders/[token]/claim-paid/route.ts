import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { OrderStatus, PaymentMethod } from "@prisma/client";
import { transitionOrder } from "@/lib/state-machine/orderStateMachine";
import { processExpiredOrders } from "@/lib/services/expiryService";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";
import { addMinutes } from "date-fns";

export async function POST(
  req: NextRequest,
  { params }: { params: { token: string } }
) {
  try {
    const ip = getClientIp(req);
    const ipLimit = checkRateLimit({
      key: `claim-paid:ip:${ip}`,
      limit: 10,
      windowMs: 60 * 1000,
    });
    if (!ipLimit.allowed) {
      return rateLimitResponse(
        "Terlalu banyak permintaan konfirmasi pembayaran. Silakan tunggu 1 menit.",
        ipLimit.resetInSeconds
      );
    }

    const { token } = params;
    if (!token || token.length < 15) {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: "Pesanan tidak ditemukan" } },
        { status: 404 }
      );
    }

    // Ensure already-expired orders are marked EXPIRED before allowing payment claim
    await processExpiredOrders();

    const order = await prisma.order.findUnique({
      where: { token },
    });

    if (!order) {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: "Pesanan tidak ditemukan" } },
        { status: 404 }
      );
    }

    if (order.paymentMethod !== PaymentMethod.QRIS) {
      return NextResponse.json(
        {
          error: {
            code: "INVALID_METHOD",
            message: "Konfirmasi transfer hanya berlaku untuk pesanan QRIS.",
          },
        },
        { status: 400 }
      );
    }

    const now = new Date();
    if (order.expiresAt && order.expiresAt < now) {
      return NextResponse.json(
        {
          error: {
            code: "ORDER_EXPIRED",
            message: "Batas waktu pembayaran pesanan ini telah habis.",
          },
        },
        { status: 400 }
      );
    }

    if (
      order.status !== OrderStatus.PENDING_PAYMENT &&
      order.status !== OrderStatus.PAYMENT_NOT_RECEIVED
    ) {
      return NextResponse.json(
        {
          error: {
            code: "INVALID_STATE",
            message: "Pesanan sudah dalam proses atau status tidak sesuai.",
          },
        },
        { status: 400 }
      );
    }

    // Auto-extend expiry by +15 minutes so the seller has ample time to check the bank account
    const extendedExpiry = addMinutes(now, 15);

    await prisma.$transaction(async (tx) => {
      await transitionOrder(tx, {
        orderId: order.id,
        expectedCurrentStatus: order.status,
        nextStatus: OrderStatus.PENDING_VALIDATION,
        actor: "customer",
        note: "Pelanggan menyatakan sudah transfer QRIS",
        extraData: {
          paidClaimedAt: now,
          expiresAt: extendedExpiry,
        },
      });
    });

    return NextResponse.json({
      ok: true,
      status: OrderStatus.PENDING_VALIDATION,
      paidClaimedAt: now.toISOString(),
      expiresAt: extendedExpiry.toISOString(),
    });
  } catch (error: unknown) {
    console.error("Error claiming payment:", error);
    const message =
      error instanceof Error && error.message
        ? error.message
        : "Gagal mengonfirmasi pembayaran";
    return NextResponse.json(
      {
        error: {
          code: "CLAIM_FAILED",
          message,
        },
      },
      { status: 400 }
    );
  }
}
