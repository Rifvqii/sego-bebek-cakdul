import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { OrderStatus, PaymentMethod } from "@prisma/client";
import { getSession } from "@/lib/session";
import { transitionOrder } from "@/lib/state-machine/orderStateMachine";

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

    if (order.status !== OrderStatus.READY) {
      return NextResponse.json(
        {
          error: {
            code: "INVALID_STATE",
            message: `Hanya pesanan yang berstatus Siap Diambil yang dapat diselesaikan.`,
          },
        },
        { status: 400 }
      );
    }

    const now = new Date();
    await prisma.$transaction(async (tx) => {
      await transitionOrder(tx, {
        orderId: order.id,
        expectedCurrentStatus: OrderStatus.READY,
        nextStatus: OrderStatus.COMPLETED,
        actor: session.adminId || "admin",
        note:
          order.paymentMethod === PaymentMethod.CASH
            ? "Kasir menerima uang tunai dan menyerahkan pesanan kepada pembeli"
            : "Pesanan QRIS diserahkan kepada pembeli",
        extraData: {
          completedAt: now,
          cashReceivedAt: order.paymentMethod === PaymentMethod.CASH ? now : undefined,
        },
      });
    });

    return NextResponse.json({
      ok: true,
      status: OrderStatus.COMPLETED,
      completedAt: now.toISOString(),
    });
  } catch (error: any) {
    console.error("Error completing order:", error);
    return NextResponse.json(
      {
        error: {
          code: "ACTION_FAILED",
          message: error.message || "Gagal menyelesaikan pesanan",
        },
      },
      { status: 400 }
    );
  }
}
