import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { OrderStatus } from "@prisma/client";
import { requireAdminSession } from "@/lib/session";
import { transitionOrder } from "@/lib/state-machine/orderStateMachine";
import { sendNotification } from "@/lib/services/notificationService";

export async function POST(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const { session, errorResponse } = await requireAdminSession();
  if (errorResponse) return errorResponse;

  try {
    const { id } = params;
    const order = await prisma.order.findUnique({
      where: { id },
    });

    if (!order) {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: "Pesanan tidak ditemukan" } },
        { status: 404 }
      );
    }

    if (
      order.status !== OrderStatus.PENDING_PAYMENT &&
      order.status !== OrderStatus.PENDING_VALIDATION &&
      order.status !== OrderStatus.PAYMENT_NOT_RECEIVED
    ) {
      return NextResponse.json(
        {
          error: {
            code: "INVALID_STATE",
            message: `Pesanan berstatus ${order.status} tidak dapat divalidasi pembayarannya.`,
          },
        },
        { status: 400 }
      );
    }

    const now = new Date();
    await prisma.$transaction(async (tx) => {
      await transitionOrder(tx, {
        orderId: order.id,
        expectedCurrentStatus: order.status,
        nextStatus: OrderStatus.PAID,
        actor: session.adminId || "admin",
        note: "Penjual mengonfirmasi uang transfer QRIS telah masuk ke rekening toko",
        extraData: {
          validatedAt: now,
          validatedById: session.adminId,
        },
      });
    });

    const appUrl = (process.env.APP_BASE_URL || "http://localhost:3000").replace(/\/$/, "");
    try {
      await sendNotification({
        orderId: order.id,
        toPhone: order.customerPhone,
        type: "PAYMENT_CONFIRMED",
        paymentMethod: order.paymentMethod,
        customerName: order.customerName,
        orderCode: order.code,
        pickupSlot: order.pickupSlot,
        totalAmount: order.totalAmount,
        trackingUrl: `${appUrl}/pesanan/${order.token}`,
      });
    } catch (notifErr) {
      console.error("Notification dispatch error:", notifErr);
    }

    return NextResponse.json({
      ok: true,
      status: OrderStatus.PAID,
      validatedAt: now.toISOString(),
    });
  } catch (error: unknown) {
    console.error("Error validating payment:", error);
    const message =
      error instanceof Error && error.message
        ? error.message
        : "Gagal memvalidasi pembayaran";
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_FAILED",
          message,
        },
      },
      { status: 400 }
    );
  }
}
