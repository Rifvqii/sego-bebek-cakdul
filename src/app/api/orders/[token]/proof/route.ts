import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { OrderStatus, PaymentMethod } from "@prisma/client";
import { saveUploadedFile } from "@/lib/upload";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";

const ALLOWED_PROOF_STATUSES = new Set<OrderStatus>([
  OrderStatus.PENDING_PAYMENT,
  OrderStatus.PENDING_VALIDATION,
  OrderStatus.PAYMENT_NOT_RECEIVED,
]);

export async function POST(
  req: NextRequest,
  { params }: { params: { token: string } }
) {
  try {
    const ip = getClientIp(req);
    const ipLimit = checkRateLimit({
      key: `proof:ip:${ip}`,
      limit: 10,
      windowMs: 60 * 1000,
    });
    if (!ipLimit.allowed) {
      return rateLimitResponse(
        "Terlalu sering mengunggah bukti pembayaran dari perangkat ini. Silakan tunggu 1 menit.",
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

    if (order.paymentMethod !== PaymentMethod.QRIS) {
      return NextResponse.json(
        {
          error: {
            code: "INVALID_METHOD",
            message: "Unggah bukti transfer hanya tersedia untuk pesanan QRIS.",
          },
        },
        { status: 400 }
      );
    }

    if (!ALLOWED_PROOF_STATUSES.has(order.status)) {
      return NextResponse.json(
        {
          error: {
            code: "INVALID_STATE",
            message: "Bukti transfer tidak dapat diunggah lagi pada status pesanan saat ini.",
          },
        },
        { status: 400 }
      );
    }

    // Rate limit upload proof: max 3/min per valid order token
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

    const formData = await req.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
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
  } catch (error: unknown) {
    console.error("Error uploading payment proof:", error);
    const message =
      error instanceof Error && error.message
        ? error.message
        : "Gagal mengunggah bukti pembayaran";
    return NextResponse.json(
      {
        error: {
          code: "UPLOAD_FAILED",
          message,
        },
      },
      { status: 400 }
    );
  }
}
