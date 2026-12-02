import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { OrderStatus } from "@prisma/client";
import { getSession } from "@/lib/session";
import { getTodayWibDateString } from "@/lib/time";
import { processExpiredOrders } from "@/lib/services/expiryService";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session.isLoggedIn) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Sesi admin tidak valid" } },
      { status: 401 }
    );
  }

  try {
    // Run lazy expiry first
    await processExpiredOrders();

    const { searchParams } = new URL(req.url);
    const dateParam = searchParams.get("date") || getTodayWibDateString();
    const statusParam = searchParams.get("status");

    // Build filter
    const where: any = {
      codeDate: dateParam,
    };

    if (statusParam && statusParam !== "ALL") {
      where.status = statusParam as OrderStatus;
    }

    const orders = await prisma.order.findMany({
      where,
      include: {
        items: true,
        events: {
          orderBy: { createdAt: "desc" },
          take: 5,
        },
      },
      orderBy: [{ pickupSlot: "asc" }, { createdAt: "asc" }],
    });

    // Counts for tabs today
    const [
      settings,
      pendingValidationCount,
      queuedPaidCount,
      queuedCashCount,
      preparingCount,
      readyCount,
      completedCount,
    ] = await Promise.all([
      prisma.storeSettings.findUnique({ where: { id: 1 } }),
      prisma.order.count({
        where: {
          codeDate: dateParam,
          status: { in: [OrderStatus.PENDING_VALIDATION, OrderStatus.PENDING_PAYMENT, OrderStatus.PAYMENT_NOT_RECEIVED] },
        },
      }),
      prisma.order.count({
        where: { codeDate: dateParam, status: OrderStatus.PAID },
      }),
      prisma.order.count({
        where: { codeDate: dateParam, status: OrderStatus.ORDERED },
      }),
      prisma.order.count({
        where: { codeDate: dateParam, status: OrderStatus.PREPARING },
      }),
      prisma.order.count({
        where: { codeDate: dateParam, status: OrderStatus.READY },
      }),
      prisma.order.count({
        where: { codeDate: dateParam, status: OrderStatus.COMPLETED },
      }),
    ]);

    return NextResponse.json({
      date: dateParam,
      orders,
      pickupToleranceMinutes: settings?.pickupToleranceMinutes ?? 30,
      tabCounts: {
        validation: pendingValidationCount,
        queued: queuedPaidCount + queuedCashCount,
        preparing: preparingCount,
        ready: readyCount,
        completed: completedCount,
      },
    });
  } catch (error) {
    console.error("Error fetching admin orders:", error);
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Gagal memuat pesanan admin" } },
      { status: 500 }
    );
  }
}
