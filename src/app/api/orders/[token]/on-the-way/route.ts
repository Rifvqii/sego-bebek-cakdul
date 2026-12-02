import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { OrderStatus } from "@prisma/client";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";

export async function POST(
  req: NextRequest,
  { params }: { params: { token: string } }
) {
  try {
    const ip = getClientIp(req);
    const ipLimit = checkRateLimit({
      key: `on-the-way:ip:${ip}`,
      limit: 10,
      windowMs: 60 * 1000,
    });
    if (!ipLimit.allowed) {
      return rateLimitResponse(
        "Terlalu banyak permintaan. Silakan tunggu 1 menit.",
        ipLimit.resetInSeconds
      );
    }

    const { token } = params;
    if (!token || token.length < 15) {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: "Pesanan tidak ditemukan" } },
        { status: 404 }
      );
    }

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

    // Idempotent: avoid creating duplicate OrderEvent rows if already signaled
    if (order.onTheWayAt) {
      return NextResponse.json({
        ok: true,
        onTheWayAt: order.onTheWayAt.toISOString(),
      });
    }

    const now = new Date();
    await prisma.$transaction(async (tx) => {
      await tx.order.update({
        where: { id: order.id },
        data: { onTheWayAt: now },
      });

      await tx.orderEvent.create({
        data: {
          orderId: order.id,
          fromStatus: order.status,
          toStatus: order.status,
          actor: "customer",
          note: "Pelanggan memberikan sinyal sedang dalam perjalanan menuju outlet",
        },
      });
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
