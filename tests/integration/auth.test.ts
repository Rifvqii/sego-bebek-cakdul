import { describe, it, expect } from "vitest";
import prisma from "@/lib/db";
import bcrypt from "bcryptjs";

describe("Admin Authentication & Database Integration", () => {
  it("has seeded admin user in database", async () => {
    const adminEmail = (process.env.ADMIN_EMAIL || "admin@example.com").toLowerCase();
    const adminPassword = process.env.ADMIN_PASSWORD || "adminpassword123";

    const admin = await prisma.user.findUnique({
      where: { email: adminEmail },
    });

    expect(admin).not.toBeNull();
    expect(admin?.name).toBe("Admin Cak Dul");

    const isMatch = await bcrypt.compare(adminPassword, admin!.passwordHash);
    expect(isMatch).toBe(true);
  });

  it("has seeded menu items and categories", async () => {
    const categories = await prisma.category.findMany();
    expect(categories.length).toBeGreaterThanOrEqual(3);

    const items = await prisma.menuItem.findMany();
    expect(items.length).toBeGreaterThanOrEqual(10);

    const settings = await prisma.storeSettings.findUnique({
      where: { id: 1 },
    });
    expect(settings).not.toBeNull();
    expect(settings?.storeName).toBe("Sego Bebek Cak Dul");
  });
});
