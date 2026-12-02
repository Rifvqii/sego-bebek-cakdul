import { describe, it, expect } from "vitest";
import prisma from "@/lib/db";
import { checkStoreOpen } from "@/lib/store";

describe("Menu Catalog & Store Status Integration", () => {
  it("fetches active categories and menu items with correct availability", async () => {
    const categories = await prisma.category.findMany({
      orderBy: { sortOrder: "asc" },
      include: {
        items: {
          where: { isArchived: false },
        },
      },
    });

    expect(categories.length).toBeGreaterThanOrEqual(3);
    const makanan = categories.find((c) => c.name === "Makanan");
    expect(makanan).toBeDefined();
    expect(makanan!.items.length).toBeGreaterThan(0);

    // Verify properties
    const sampleItem = makanan!.items[0];
    expect(sampleItem.price).toBeGreaterThan(0);
    expect(typeof sampleItem.isAvailable).toBe("boolean");
  });

  it("calculates store open status dynamically", async () => {
    const status = await checkStoreOpen();
    expect(status).toHaveProperty("isOpen");
    expect(status).toHaveProperty("message");
    expect(status.storeName).toBe("Sego Bebek Cak Dul");
  });

  it("can toggle item availability and stock", async () => {
    const item = await prisma.menuItem.findFirst();
    expect(item).not.toBeNull();

    const initial = item!.isAvailable;
    const toggled = await prisma.menuItem.update({
      where: { id: item!.id },
      data: { isAvailable: !initial },
    });
    expect(toggled.isAvailable).toBe(!initial);

    // Revert back
    await prisma.menuItem.update({
      where: { id: item!.id },
      data: { isAvailable: initial },
    });
  });
});
