import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/db";
import { requireAdminSession } from "@/lib/session";
import { isSafeImageUrl } from "@/lib/validation";

const patchMenuSchema = z.object({
  isAvailable: z.boolean().optional(),
  stock: z.number().int().nonnegative().max(100_000).optional().nullable(),
});

const updateMenuSchema = z.object({
  name: z.string().trim().min(1, "Nama menu wajib diisi").max(150),
  categoryId: z.string().min(1, "Kategori wajib dipilih").max(100),
  price: z.number().int().positive("Harga harus angka positif").max(100_000_000),
  description: z.string().trim().max(1000).optional().nullable(),
  imageUrl: z
    .string()
    .trim()
    .max(500)
    .refine((val) => isSafeImageUrl(val), "URL gambar tidak valid")
    .optional()
    .nullable(),
  isAvailable: z.boolean().default(true),
  stock: z.number().int().nonnegative().max(100_000).optional().nullable(),
  prepMinutes: z.number().int().positive().max(240).default(10),
  sortOrder: z.number().int().default(0),
});

export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const { errorResponse } = await requireAdminSession();
  if (errorResponse) return errorResponse;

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
  const { errorResponse } = await requireAdminSession();
  if (errorResponse) return errorResponse;

  try {
    const body = await req.json().catch(() => null);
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
  const { errorResponse } = await requireAdminSession();
  if (errorResponse) return errorResponse;

  try {
    const body = await req.json().catch(() => null);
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
  const { errorResponse } = await requireAdminSession();
  if (errorResponse) return errorResponse;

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
