import { NextResponse } from "next/server";
import prisma from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const categories = await prisma.category.findMany({
      orderBy: { sortOrder: "asc" },
      include: {
        items: {
          where: { isArchived: false },
          orderBy: { sortOrder: "asc" },
        },
      },
    });

    const formattedCategories = categories.map((cat) => ({
      id: cat.id,
      name: cat.name,
      sortOrder: cat.sortOrder,
      items: cat.items.map((item) => ({
        id: item.id,
        categoryId: item.categoryId,
        name: item.name,
        description: item.description,
        price: item.price,
        imageUrl: item.imageUrl,
        isAvailable: item.isAvailable,
        stock: item.stock,
        isOutOfStock: !item.isAvailable || (item.stock !== null && item.stock <= 0),
        prepMinutes: item.prepMinutes,
        sortOrder: item.sortOrder,
      })),
    }));

    // Flat list of all available items
    const allItems = formattedCategories.flatMap((cat) => cat.items);

    return NextResponse.json({
      categories: formattedCategories,
      items: allItems,
    });
  } catch (error) {
    console.error("Error fetching menu:", error);
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Gagal memuat daftar menu" } },
      { status: 500 }
    );
  }
}
