import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { requireAdminSession } from "@/lib/session";
import { getTodayWibDateString, formatWibTime } from "@/lib/time";
import { escapeCsvCell, parseDateParam } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { errorResponse } = await requireAdminSession();
  if (errorResponse) return errorResponse;

  try {
    const { searchParams } = new URL(req.url);
    const date = parseDateParam(searchParams.get("date"), getTodayWibDateString());

    const orders = await prisma.order.findMany({
      where: { codeDate: date },
      include: { items: true },
      orderBy: { createdAt: "asc" },
    });

    // Build sanitized CSV content (protects against Excel/Sheets CSV Formula Injection)
    const csvRows: string[] = [];
    csvRows.push(escapeCsvCell("REKAP PENJUALAN SEGO BEBEK CAK DUL"));
    csvRows.push(`${escapeCsvCell("Tanggal")},${escapeCsvCell(date)}`);
    csvRows.push("");
    csvRows.push(
      [
        "Kode Pesanan",
        "Nama Pelanggan",
        "No WhatsApp",
        "Metode Bayar",
        "Status",
        "Subtotal",
        "Kode Unik",
        "Total Bayar",
        "Waktu Ambil (Slot)",
        "Waktu Selesai",
        "Menu Dipesan",
      ]
        .map(escapeCsvCell)
        .join(",")
    );

    for (const o of orders) {
      const menuList = o.items.map((i) => `${i.qty}x ${i.nameSnap}`).join("; ");
      const slotStr = formatWibTime(o.pickupSlot);
      const completedStr = o.completedAt ? formatWibTime(o.completedAt) : "-";

      csvRows.push(
        [
          o.code,
          o.customerName,
          o.customerPhone,
          o.paymentMethod,
          o.status,
          o.subtotal,
          o.uniqueCode,
          o.totalAmount,
          slotStr,
          completedStr,
          menuList,
        ]
          .map(escapeCsvCell)
          .join(",")
      );
    }

    const csvContent = "\uFEFF" + csvRows.join("\r\n"); // UTF-8 BOM for Excel compatibility

    return new NextResponse(csvContent, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="rekap-cak-dul-${date}.csv"`,
        "Cache-Control": "no-store",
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
