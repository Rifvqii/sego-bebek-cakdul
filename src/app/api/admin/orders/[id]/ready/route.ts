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

    if (order.status !== OrderStatus.PREPARING) {
      return NextResponse.json(
        {
          error: {
            code: "INVALID_STATE",
            message:
              "Hanya pesanan yang sedang diproses yang dapat ditandai Siap Diambil.",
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

    const notif = await sendNotification({
      orderId: order.id,
      toPhone: order.customerPhone,
      type: "ORDER_READY",
      paymentMethod: order.paymentMethod,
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
  } catch (error: unknown) {
    console.error("Error setting order ready:", error);
    const message =
      error instanceof Error && error.message
        ? error.message
        : "Gagal menandai pesanan siap diambil";
    return NextResponse.json(
      {
        error: {
          code: "ACTION_FAILED",
          message,
        },
      },
      { status: 400 }
    );
  }
}
