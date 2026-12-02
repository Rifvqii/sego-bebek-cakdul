import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { OrderStatus, PaymentMethod } from "@prisma/client";
import { getSession } from "@/lib/session";
import { getTodayWibDateString, formatWibTime } from "@/lib/time";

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

    const orders = await prisma.order.findMany({
      where: { codeDate: date },
      include: { items: true },
      orderBy: { createdAt: "asc" },
    });

    const completed = orders.filter((o) => o.status === OrderStatus.COMPLETED);

    // Build CSV content
    const csvRows: string[] = [];
    csvRows.push(`"REKAP PENJUALAN SEGO BEBEK CAK DUL"`);
    csvRows.push(`"Tanggal","${date}"`);
    csvRows.push("");
    csvRows.push(`"Kode Pesanan","Nama Pelanggan","No WhatsApp","Metode Bayar","Status","Subtotal","Kode Unik","Total Bayar","Waktu Ambil (Slot)","Waktu Selesai","Menu Dipesan"`);

    for (const o of orders) {
      const menuList = o.items.map((i) => `${i.qty}x ${i.nameSnap}`).join("; ");
      const slotStr = formatWibTime(o.pickupSlot);
      const completedStr = o.completedAt ? formatWibTime(o.completedAt) : "-";

      csvRows.push(
        `"${o.code}","${o.customerName}","${o.customerPhone}","${o.paymentMethod}","${o.status}","${o.subtotal}","${o.uniqueCode}","${o.totalAmount}","${slotStr}","${completedStr}","${menuList.replace(/"/g, '""')}"`
      );
    }

    const csvContent = "\uFEFF" + csvRows.join("\r\n"); // UTF-8 BOM for Excel compatibility

    return new NextResponse(csvContent, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="rekap-cak-dul-${date}.csv"`,
      },
    });
  } catch (error) {
    console.error("Error exporting report CSV:", error);
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Gagal mengekspor laporan CSV" } },
      { status: 500 }
    );
  }
}
