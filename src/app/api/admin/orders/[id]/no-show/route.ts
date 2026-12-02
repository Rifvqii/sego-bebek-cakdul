import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { OrderStatus } from "@prisma/client";
import { requireAdminSession } from "@/lib/session";
import { transitionOrder } from "@/lib/state-machine/orderStateMachine";

export async function POST(
  req: NextRequest,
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

    if (order.status !== OrderStatus.READY) {
      return NextResponse.json(
        {
          error: {
            code: "INVALID_STATE",
            message:
              "Hanya pesanan yang sudah Siap Diambil yang dapat ditandai Tidak Diambil (No-Show).",
          },
        },
        { status: 400 }
      );
    }

    // Verify tolerance minutes (max(readyAt, pickupSlot) + pickupToleranceMinutes)
    const settings = await prisma.storeSettings.findUnique({ where: { id: 1 } });
    const toleranceMinutes = settings?.pickupToleranceMinutes ?? 30;
    const readyMs = order.readyAt ? new Date(order.readyAt).getTime() : 0;
    const slotMs = new Date(order.pickupSlot).getTime();
    const thresholdMs = Math.max(readyMs, slotMs) + toleranceMinutes * 60 * 1000;

    const { searchParams } = new URL(req.url);
    const force = searchParams.get("force") === "true";

    if (!force && Date.now() < thresholdMs) {
      return NextResponse.json(
        {
          error: {
            code: "TOLERANCE_NOT_EXCEEDED",
            message: `Pesanan belum melewati batas toleransi pengambilan (${toleranceMinutes} menit). Penjual hanya dapat menandai Tidak Diambil setelah batas toleransi terlewat.`,
          },
        },
        { status: 400 }
      );
    }

    await prisma.$transaction(async (tx) => {
      await transitionOrder(tx, {
        orderId: order.id,
        expectedCurrentStatus: OrderStatus.READY,
        nextStatus: OrderStatus.NO_SHOW,
        actor: session.adminId || "admin",
        note: "Penjual menandai pesanan tidak diambil setelah melewati batas toleransi",
      });
    });

    return NextResponse.json({
      ok: true,
      status: OrderStatus.NO_SHOW,
    });
  } catch (error: unknown) {
    console.error("Error setting order no-show:", error);
    const message =
      error instanceof Error && error.message
        ? error.message
        : "Gagal menandai tidak diambil";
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
