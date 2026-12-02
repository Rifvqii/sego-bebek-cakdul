import { NextRequest, NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/session";
import { saveUploadedFile } from "@/lib/upload";

export async function POST(req: NextRequest) {
  const { errorResponse } = await requireAdminSession();
  if (errorResponse) return errorResponse;

  try {
    const formData = await req.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: { code: "VALIDATION_ERROR", message: "Berkas gambar tidak ditemukan" } },
        { status: 400 }
      );
    }

    const { url } = await saveUploadedFile(file);

    return NextResponse.json({ url });
  } catch (error: unknown) {
    console.error("Error uploading menu image:", error);
    const message =
      error instanceof Error && error.message ? error.message : "Gagal mengunggah gambar";
    return NextResponse.json(
      {
        error: {
          code: "UPLOAD_ERROR",
          message,
        },
      },
      { status: 400 }
    );
  }
}
