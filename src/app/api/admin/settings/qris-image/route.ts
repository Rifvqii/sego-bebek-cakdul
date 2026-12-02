import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { saveUploadedFile } from "@/lib/upload";
import prisma from "@/lib/db";

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session.isLoggedIn) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Sesi tidak valid" } },
      { status: 401 }
    );
  }

  try {
    const formData = await req.formData();
    const file = formData.get("file") as File | null;

    if (!file) {
      return NextResponse.json(
        { error: { code: "VALIDATION_ERROR", message: "Berkas QRIS tidak ditemukan" } },
        { status: 400 }
      );
    }

    const { url } = await saveUploadedFile(file);

    await prisma.storeSettings.update({
      where: { id: 1 },
      data: { qrisImageUrl: url },
    });

    return NextResponse.json({ url });
  } catch (error: any) {
    console.error("Error uploading QRIS image:", error);
    return NextResponse.json(
      {
        error: {
          code: "UPLOAD_ERROR",
          message: error.message || "Gagal mengunggah gambar QRIS",
        },
      },
      { status: 400 }
    );
  }
}
