import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/db";
import { getSession } from "@/lib/session";

const patchMenuSchema = z.object({
  isAvailable: z.boolean().optional(),
  stock: z.number().int().nonnegative().optional().nullable(),
});

const updateMenuSchema = z.object({
  name: z.string().min(1, "Nama menu wajib diisi"),
  categoryId: z.string().min(1, "Kategori wajib dipilih"),
  price: z.number().int().positive("Harga harus angka positif"),
  description: z.string().optional().nullable(),
  imageUrl: z.string().optional().nullable(),
  isAvailable: z.boolean().default(true),
  stock: z.number().int().nonnegative().optional().nullable(),
  prepMinutes: z.number().int().positive().default(10),
  sortOrder: z.number().int().default(0),
});

export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = await getSession();
  if (!session.isLoggedIn) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Sesi tidak valid" } },
      { status: 401 }
    );
  }

  try {
    const item = await prisma.menuItem.findUnique({
      where: { id: params.id },
      include: { category: true },
    });

    if (!item) {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: "Menu tidak ditemukan" } },
        { status: 404 }
      );
    }

    return NextResponse.json(item);
  } catch (error) {
    console.error("Error fetching menu detail:", error);
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Gagal memuat detail menu" } },
      { status: 500 }
    );
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = await getSession();
  if (!session.isLoggedIn) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Sesi tidak valid" } },
      { status: 401 }
    );
  }

  try {
    const body = await req.json();
    const parsed = patchMenuSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: parsed.error.errors[0]?.message || "Input tidak valid",
          },
        },
        { status: 400 }
      );
    }

    const updated = await prisma.menuItem.update({
      where: { id: params.id },
      data: parsed.data,
    });

    return NextResponse.json(updated);
  } catch (error) {
    console.error("Error patching menu:", error);
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Gagal memperbarui status menu" } },
      { status: 500 }
    );
  }
}

export async function PUT(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = await getSession();
  if (!session.isLoggedIn) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Sesi tidak valid" } },
      { status: 401 }
    );
  }

  try {
    const body = await req.json();
    const parsed = updateMenuSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: parsed.error.errors[0]?.message || "Input tidak valid",
          },
        },
        { status: 400 }
      );
    }

    const {
      name,
      categoryId,
      price,
      description,
      imageUrl,
      isAvailable,
      stock,
      prepMinutes,
      sortOrder,
    } = parsed.data;

    const updated = await prisma.menuItem.update({
      where: { id: params.id },
      data: {
        name,
        categoryId,
        price,
        description: description || null,
        imageUrl: imageUrl || null,
        isAvailable,
        stock: stock !== undefined ? stock : null,
        prepMinutes,
        sortOrder,
      },
    });

    return NextResponse.json(updated);
  } catch (error) {
    console.error("Error updating menu:", error);
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Gagal memperbarui menu" } },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = await getSession();
  if (!session.isLoggedIn) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Sesi tidak valid" } },
      { status: 401 }
    );
  }

  try {
    // Soft-archive menu item so existing orders won't break foreign keys
    const archived = await prisma.menuItem.update({
      where: { id: params.id },
      data: { isArchived: true },
    });

    return NextResponse.json({
      ok: true,
      message: `Menu ${archived.name} berhasil diarsipkan`,
    });
  } catch (error) {
    console.error("Error archiving menu:", error);
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Gagal mengarsipkan menu" } },
      { status: 500 }
    );
  }
}
