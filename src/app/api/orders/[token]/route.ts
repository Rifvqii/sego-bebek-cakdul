import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { OrderStatus } from "@prisma/client";
import { processExpiredOrders } from "@/lib/services/expiryService";

export async function GET(
  _req: NextRequest,
  { params }: { params: { token: string } }
) {
  try {
    const { token } = params;
    if (!token || token.length < 15) {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: "Pesanan tidak ditemukan" } },
        { status: 404 }
      );
    }

    // Lazy expiry check
    await processExpiredOrders();

    const order = await prisma.order.findUnique({
      where: { token },
      include: {
        items: true,
        events: {
          orderBy: { createdAt: "desc" },
          take: 10,
        },
      },
    });

    if (!order) {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: "Pesanan tidak ditemukan" } },
        { status: 404 }
      );
    }

    // Fetch store contact & maps for buyer
    const settings = await prisma.storeSettings.findUnique({
      where: { id: 1 },
      select: {
        storeName: true,
        address: true,
        mapsUrl: true,
        contactWhatsapp: true,
        qrisImageUrl: true,
        pickupToleranceMinutes: true,
      },
    });

    return NextResponse.json({
      order: {
        id: order.id,
        code: order.code,
        token: order.token,
        customerName: order.customerName,
        customerPhone: order.customerPhone,
        note: order.note,
        paymentMethod: order.paymentMethod,
        status: order.status,
        subtotal: order.subtotal,
        uniqueCode: order.uniqueCode,
        totalAmount: order.totalAmount,
        pickupSlot: order.pickupSlot.toISOString(),
        expiresAt: order.expiresAt ? order.expiresAt.toISOString() : null,
        paymentProofUrl: order.paymentProofUrl,
        paidClaimedAt: order.paidClaimedAt ? order.paidClaimedAt.toISOString() : null,
        readyAt: order.readyAt ? order.readyAt.toISOString() : null,
        onTheWayAt: order.onTheWayAt ? order.onTheWayAt.toISOString() : null,
        completedAt: order.completedAt ? order.completedAt.toISOString() : null,
        createdAt: order.createdAt.toISOString(),
        items: order.items.map((i) => ({
          id: i.id,
          nameSnap: i.nameSnap,
          priceSnap: i.priceSnap,
          qty: i.qty,
          note: i.note,
        })),
      },
      store: settings,
    });
  } catch (error) {
    console.error("Error fetching order by token:", error);
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Gagal memuat status pesanan" } },
      { status: 500 }
    );
  }
}
