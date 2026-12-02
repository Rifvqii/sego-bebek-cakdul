import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { saveUploadedFile } from "@/lib/upload";
import { checkRateLimit, rateLimitResponse } from "@/lib/rateLimit";

export async function POST(
  req: NextRequest,
  { params }: { params: { token: string } }
) {
  try {
    const { token } = params;

    // Rate limit upload proof: max 3/min per token
    const proofLimit = checkRateLimit({
      key: `proof:token:${token}`,
      limit: 3,
      windowMs: 60 * 1000,
    });
    if (!proofLimit.allowed) {
      return rateLimitResponse(
        "Terlalu sering mengunggah bukti pembayaran. Silakan tunggu 1 menit sebelum mengunggah kembali.",
        proofLimit.resetInSeconds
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

    const formData = await req.formData();
    const file = formData.get("file") as File | null;

    if (!file) {
      return NextResponse.json(
        { error: { code: "VALIDATION_ERROR", message: "Berkas bukti tidak ditemukan" } },
        { status: 400 }
      );
    }

    const { url } = await saveUploadedFile(file);

    await prisma.order.update({
      where: { id: order.id },
      data: { paymentProofUrl: url },
    });

    await prisma.orderEvent.create({
      data: {
        orderId: order.id,
        fromStatus: order.status,
        toStatus: order.status,
        actor: "customer",
        note: "Pelanggan mengunggah bukti pembayaran transfer QRIS",
      },
    });

    return NextResponse.json({ ok: true, url });
  } catch (error: any) {
    console.error("Error uploading payment proof:", error);
    return NextResponse.json(
      {
        error: {
          code: "UPLOAD_FAILED",
          message: error.message || "Gagal mengunggah bukti pembayaran",
        },
      },
      { status: 400 }
    );
  }
}
