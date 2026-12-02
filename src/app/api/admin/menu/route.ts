import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/db";
import { requireAdminSession } from "@/lib/session";
import { isSafeImageUrl } from "@/lib/validation";

const createMenuSchema = z.object({
  name: z.string().trim().min(1, "Nama menu wajib diisi").max(150),
  categoryId: z.string().min(1, "Kategori wajib dipilih").max(100),
  price: z.number().int().positive("Harga harus berupa angka positif").max(100_000_000),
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

export async function GET() {
  const { errorResponse } = await requireAdminSession();
  if (errorResponse) return errorResponse;

  try {
    const items = await prisma.menuItem.findMany({
      where: { isArchived: false },
      include: {
        category: true,
      },
      orderBy: [{ category: { sortOrder: "asc" } }, { sortOrder: "asc" }, { name: "asc" }],
    });

    return NextResponse.json(items);
  } catch (error) {
    console.error("Error fetching admin menu:", error);
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Gagal memuat daftar menu admin" } },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const { errorResponse } = await requireAdminSession();
  if (errorResponse) return errorResponse;

  try {
    const body = await req.json().catch(() => null);
    const parsed = createMenuSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: parsed.error.errors[0]?.message || "Data menu tidak valid",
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

    const newItem = await prisma.menuItem.create({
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
      include: {
        category: true,
      },
    });

    return NextResponse.json(newItem, { status: 201 });
  } catch (error) {
    console.error("Error creating menu item:", error);
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Gagal menambahkan menu baru" } },
      { status: 500 }
    );
  }
}
