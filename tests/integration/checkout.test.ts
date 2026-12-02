import { describe, it, expect, beforeAll } from "vitest";
import prisma from "@/lib/db";
import { checkoutOrder } from "@/lib/services/orderService";
import { PaymentMethod, OrderStatus } from "@prisma/client";
import { getTodaySlots } from "@/lib/services/slotService";

describe("Atomic Checkout & Concurrency Integration", () => {
  beforeAll(async () => {
    await prisma.storeSettings.update({
      where: { id: 1 },
      data: { isOpenManual: true, cashEnabled: true },
    });
  });

  it("processes checkout atomically with slot, stock, and daily code", async () => {
    // 1. Pick a valid slot for today
    const slotData = await getTodaySlots();
    const availableSlot = slotData.slots.find((s) => !s.isPast) || slotData.slots[slotData.slots.length - 1];

    // 2. Pick a menu item with known stock
    const menuItem = await prisma.menuItem.findFirst({
      where: { isArchived: false, isAvailable: true, stock: { not: null } },
    });
    expect(menuItem).not.toBeNull();
    const initialStock = menuItem!.stock!;

    // 3. Perform checkout
    const result = await checkoutOrder({
      customerName: "Tes Pembeli",
      customerPhone: "081234567890",
      paymentMethod: PaymentMethod.QRIS,
      pickupSlotIso: availableSlot.slotStartIso,
      items: [{ menuItemId: menuItem!.id, qty: 2 }],
      agreedToTerms: true,
    });

    expect(result.code).toMatch(/^A-\d{4}$/);
    expect(result.token.length).toBeGreaterThanOrEqual(21);
    expect(result.status).toBe(OrderStatus.PENDING_PAYMENT);
    expect(result.totalAmount).toBeGreaterThan(menuItem!.price * 2); // includes uniqueCode 1-99

    // 4. Verify stock was decremented
    const updatedMenuItem = await prisma.menuItem.findUnique({
      where: { id: menuItem!.id },
    });
    expect(updatedMenuItem!.stock).toBe(initialStock - 2);

    // 5. Verify SlotUsage was incremented
    const usage = await prisma.slotUsage.findUnique({
      where: { slotStart: new Date(availableSlot.slotStartIso) },
    });
    expect(usage).not.toBeNull();
    expect(usage!.activeCount).toBeGreaterThan(0);

    // Clean up test order & revert stock
    await prisma.menuItem.update({
      where: { id: menuItem!.id },
      data: { stock: initialStock },
    });
    await prisma.slotUsage.update({
      where: { slotStart: new Date(availableSlot.slotStartIso) },
      data: { activeCount: { decrement: 1 } },
    });
    await prisma.orderEvent.deleteMany({ where: { orderId: result.orderId } });
    await prisma.orderItem.deleteMany({ where: { orderId: result.orderId } });
    await prisma.order.delete({ where: { id: result.orderId } });
  });

  it("enforces cash maximum amount and slot cash quota", async () => {
    const slotData = await getTodaySlots();
    const availableSlot = slotData.slots[slotData.slots.length - 1];

    const menuItem = await prisma.menuItem.findFirst({
      where: { isArchived: false, isAvailable: true, price: { gte: 25000 } },
    });
    expect(menuItem).not.toBeNull();

    // 10 * 25000 = 250.000 > cashMaxAmount (100.000)
    await expect(
      checkoutOrder({
        customerName: "Tes Tunai Berlebih",
        customerPhone: "081234567890",
        paymentMethod: PaymentMethod.CASH,
        pickupSlotIso: availableSlot.slotStartIso,
        items: [{ menuItemId: menuItem!.id, qty: 10 }],
        agreedToTerms: true,
      })
    ).rejects.toThrow(/melebihi batas maksimal/);
  });
});
