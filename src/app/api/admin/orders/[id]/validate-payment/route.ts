import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { OrderStatus } from "@prisma/client";
import { getSession } from "@/lib/session";
import { transitionOrder } from "@/lib/state-machine/orderStateMachine";
import { sendNotification } from "@/lib/services/notificationService";

export async function POST(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = await getSession();
  if (!session.isLoggedIn) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Sesi admin tidak valid" } },
      { status: 401 }
    );
  }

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

    const appUrl = process.env.APP_BASE_URL || "http://localhost:3000";
    sendNotification({
      orderId: order.id,
      toPhone: order.customerPhone,
      type: "PAYMENT_CONFIRMED",
      customerName: order.customerName,
      orderCode: order.code,
      pickupSlot: order.pickupSlot,
      totalAmount: order.totalAmount,
      trackingUrl: `${appUrl}/pesanan/${order.token}`,
    }).catch((e) => console.error("Notification dispatch error:", e));

    return NextResponse.json({
      ok: true,
      status: OrderStatus.PAID,
      validatedAt: now.toISOString(),
    });
  } catch (error: any) {
    console.error("Error validating payment:", error);
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_FAILED",
          message: error.message || "Gagal memvalidasi pembayaran",
        },
      },
      { status: 400 }
    );
  }
}
