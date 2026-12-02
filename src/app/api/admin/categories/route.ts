import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { requireAdminSession } from "@/lib/session";

export async function GET() {
  const { errorResponse } = await requireAdminSession();
  if (errorResponse) return errorResponse;

  try {
    const categories = await prisma.category.findMany({
      orderBy: { sortOrder: "asc" },
    });
    return NextResponse.json(categories);
  } catch (error) {
    console.error("Error fetching categories:", error);
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Gagal memuat kategori" } },
      { status: 500 }
    );
  }
}
