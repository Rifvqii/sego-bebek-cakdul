import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { OrderStatus } from "@prisma/client";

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

    if (order.status !== OrderStatus.READY) {
      return NextResponse.json(
        {
          error: {
            code: "INVALID_STATE",
            message: "Tombol ini hanya dapat digunakan saat pesanan sudah siap diambil.",
          },
        },
        { status: 400 }
      );
    }

    const now = new Date();
    await prisma.order.update({
      where: { id: order.id },
      data: { onTheWayAt: now },
    });

    await prisma.orderEvent.create({
      data: {
        orderId: order.id,
        fromStatus: order.status,
        toStatus: order.status,
        actor: "customer",
        note: "Pelanggan memberikan sinyal sedang dalam perjalanan menuju outlet",
      },
    });

    return NextResponse.json({ ok: true, onTheWayAt: now.toISOString() });
  } catch (error) {
    console.error("Error setting on-the-way signal:", error);
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Gagal mengirim sinyal perjalanan" } },
      { status: 500 }
    );
  }
}
