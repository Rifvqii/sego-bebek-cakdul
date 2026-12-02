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

    if (order.status !== OrderStatus.PENDING_VALIDATION) {
      return NextResponse.json(
        {
          error: {
            code: "INVALID_STATE",
            message:
              "Hanya pesanan yang sedang menunggu validasi yang dapat ditandai uang belum masuk.",
          },
        },
        { status: 400 }
      );
    }

    await prisma.$transaction(async (tx) => {
      await transitionOrder(tx, {
        orderId: order.id,
        expectedCurrentStatus: OrderStatus.PENDING_VALIDATION,
        nextStatus: OrderStatus.PAYMENT_NOT_RECEIVED,
        actor: session.adminId || "admin",
        note: "Penjual memeriksa mutasi rekening dan dana belum masuk",
      });
    });

    const appUrl = (process.env.APP_BASE_URL || "http://localhost:3000").replace(/\/$/, "");
    try {
      await sendNotification({
        orderId: order.id,
        toPhone: order.customerPhone,
        type: "PAYMENT_NOT_RECEIVED",
        paymentMethod: order.paymentMethod,
        customerName: order.customerName,
        orderCode: order.code,
        totalAmount: order.totalAmount,
        trackingUrl: `${appUrl}/bayar/${order.token}`,
      });
    } catch (notifErr) {
      console.error("Notification dispatch error:", notifErr);
    }

    return NextResponse.json({
      ok: true,
      status: OrderStatus.PAYMENT_NOT_RECEIVED,
    });
  } catch (error: unknown) {
    console.error("Error setting payment not received:", error);
    const message =
      error instanceof Error && error.message
        ? error.message
        : "Gagal mengubah status pembayaran";
    return NextResponse.json(
      {
        error: {
          code: "UPDATE_FAILED",
          message,
        },
      },
      { status: 400 }
    );
  }
}
