import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { OrderStatus, PaymentMethod } from "@prisma/client";
import { getSession } from "@/lib/session";
import { getTodayWibDateString } from "@/lib/time";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session.isLoggedIn) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Sesi admin tidak valid" } },
      { status: 401 }
    );
  }

  try {
    const { searchParams } = new URL(req.url);
    const date = searchParams.get("date") || getTodayWibDateString();

    // Fetch all orders for this date
    const orders = await prisma.order.findMany({
      where: { codeDate: date },
      include: { items: true },
    });

    const totalOrders = orders.length;
    const completedOrders = orders.filter((o) => o.status === OrderStatus.COMPLETED);
    const noShowOrders = orders.filter((o) => o.status === OrderStatus.NO_SHOW);
    const expiredOrders = orders.filter((o) => o.status === OrderStatus.EXPIRED);

    // Revenue calculations (only from COMPLETED orders)
    let totalRevenue = 0;
    let qrisRevenue = 0;
    let cashRevenue = 0;

    for (const o of completedOrders) {
      totalRevenue += o.totalAmount;
      if (o.paymentMethod === PaymentMethod.QRIS) {
        qrisRevenue += o.totalAmount;
      } else {
        cashRevenue += o.totalAmount;
      }
    }

    // Top selling items
    const itemMap = new Map<string, { name: string; qty: number; revenue: number }>();
    for (const o of completedOrders) {
      for (const item of o.items) {
        const existing = itemMap.get(item.nameSnap) || {
          name: item.nameSnap,
          qty: 0,
          revenue: 0,
        };
        existing.qty += item.qty;
        existing.revenue += item.priceSnap * item.qty;
        itemMap.set(item.nameSnap, existing);
      }
    }

    const topItems = Array.from(itemMap.values()).sort((a, b) => b.qty - a.qty);

    return NextResponse.json({
      date,
      summary: {
        totalOrders,
        completedCount: completedOrders.length,
        noShowCount: noShowOrders.length,
        expiredCount: expiredOrders.length,
        totalRevenue,
        qrisRevenue,
        cashRevenue,
      },
      topItems,
      orders: completedOrders.map((o) => ({
        id: o.id,
        code: o.code,
        customerName: o.customerName,
        paymentMethod: o.paymentMethod,
        totalAmount: o.totalAmount,
        completedAt: o.completedAt?.toISOString(),
        itemCount: o.items.reduce((s, i) => s + i.qty, 0),
      })),
    });
  } catch (error) {
    console.error("Error fetching reports:", error);
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Gagal memuat rekap laporan" } },
      { status: 500 }
    );
  }
}
