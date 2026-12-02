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

    if (order.status !== OrderStatus.PREPARING) {
      return NextResponse.json(
        {
          error: {
            code: "INVALID_STATE",
            message: `Hanya pesanan yang sedang diproses yang dapat ditandai Siap Diambil.`,
          },
        },
        { status: 400 }
      );
    }

    const now = new Date();
    await prisma.$transaction(async (tx) => {
      await transitionOrder(tx, {
        orderId: order.id,
        expectedCurrentStatus: OrderStatus.PREPARING,
        nextStatus: OrderStatus.READY,
        actor: session.adminId || "admin",
        note: "Pesanan selesai dimasak dan siap diambil",
        extraData: {
          readyAt: now,
        },
      });
    });

    // Send ready notification (recorded to log and database)
    const notif = await sendNotification({
      orderId: order.id,
      toPhone: order.customerPhone,
      type: "ORDER_READY",
      customerName: order.customerName,
      orderCode: order.code,
      totalAmount: order.totalAmount,
    });

    return NextResponse.json({
      ok: true,
      status: OrderStatus.READY,
      readyAt: now.toISOString(),
      waLink: notif.waLink,
    });
  } catch (error: any) {
    console.error("Error setting order ready:", error);
    return NextResponse.json(
      {
        error: {
          code: "ACTION_FAILED",
          message: error.message || "Gagal menandai pesanan siap diambil",
        },
      },
      { status: 400 }
    );
  }
}
