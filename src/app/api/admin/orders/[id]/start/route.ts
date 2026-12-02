import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { OrderStatus } from "@prisma/client";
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
  } catch (error: any) {
    console.error("Error starting order preparation:", error);
    return NextResponse.json(
      {
        error: {
          code: "ACTION_FAILED",
          message: error.message || "Gagal memulai proses dapur",
        },
      },
      { status: 400 }
    );
  }
}
