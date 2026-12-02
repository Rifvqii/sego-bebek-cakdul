import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { OrderStatus } from "@prisma/client";
import { transitionOrder } from "@/lib/state-machine/orderStateMachine";
import { addMinutes } from "date-fns";

export async function POST(
  _req: NextRequest,
  { params }: { params: { token: string } }
) {
  try {
    const { token } = params;

    const order = await prisma.order.findUnique({
      where: { token },
    });

    if (!order) {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: "Pesanan tidak ditemukan" } },
        { status: 404 }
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

    const now = new Date();
    // Auto-extend expiry by +15 minutes once so the seller has ample time to check the bank account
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
  } catch (error: any) {
    console.error("Error claiming payment:", error);
    return NextResponse.json(
      {
        error: {
          code: "CLAIM_FAILED",
          message: error.message || "Gagal mengonfirmasi pembayaran",
        },
      },
      { status: 400 }
    );
  }
}
