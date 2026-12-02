import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { OrderStatus } from "@prisma/client";
import { requireAdminSession } from "@/lib/session";
import { transitionOrder } from "@/lib/state-machine/orderStateMachine";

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

    if (order.status !== OrderStatus.PAID && order.status !== OrderStatus.ORDERED) {
      return NextResponse.json(
        {
          error: {
            code: "INVALID_STATE",
            message: `Pesanan berstatus ${order.status} tidak dapat dipindahkan ke proses dapur.`,
          },
        },
        { status: 400 }
      );
    }

    await prisma.$transaction(async (tx) => {
      await transitionOrder(tx, {
        orderId: order.id,
        expectedCurrentStatus: order.status,
        nextStatus: OrderStatus.PREPARING,
        actor: session.adminId || "admin",
        note: "Dapur mulai memasak pesanan",
      });
    });

    return NextResponse.json({
      ok: true,
      status: OrderStatus.PREPARING,
    });
  } catch (error: unknown) {
    console.error("Error starting order preparation:", error);
    const message =
      error instanceof Error && error.message ? error.message : "Gagal memulai proses dapur";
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
