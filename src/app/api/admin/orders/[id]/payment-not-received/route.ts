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

    if (order.status !== OrderStatus.PENDING_VALIDATION) {
      return NextResponse.json(
        {
          error: {
            code: "INVALID_STATE",
            message: `Hanya pesanan yang sedang menunggu validasi yang dapat ditandai uang belum masuk.`,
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

    const appUrl = process.env.APP_BASE_URL || "http://localhost:3000";
    sendNotification({
      orderId: order.id,
      toPhone: order.customerPhone,
      type: "PAYMENT_NOT_RECEIVED",
      customerName: order.customerName,
      orderCode: order.code,
      totalAmount: order.totalAmount,
      trackingUrl: `${appUrl}/bayar/${order.token}`,
    }).catch((e) => console.error("Notification dispatch error:", e));

    return NextResponse.json({
      ok: true,
      status: OrderStatus.PAYMENT_NOT_RECEIVED,
    });
  } catch (error: any) {
    console.error("Error setting payment not received:", error);
    return NextResponse.json(
      {
        error: {
          code: "UPDATE_FAILED",
          message: error.message || "Gagal mengubah status pembayaran",
        },
      },
      { status: 400 }
    );
  }
}
