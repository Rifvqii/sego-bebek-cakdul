import { describe, it, expect, beforeAll } from "vitest";
import prisma from "@/lib/db";
import { checkoutOrder } from "@/lib/services/orderService";
import { PaymentMethod, OrderStatus } from "@prisma/client";
import { getTodaySlots } from "@/lib/services/slotService";
import { transitionOrder } from "@/lib/state-machine/orderStateMachine";

describe("Admin Operational Workflow & Actions", () => {
  beforeAll(async () => {
    await prisma.storeSettings.update({
      where: { id: 1 },
      data: { isOpenManual: true, cashEnabled: true },
    });
  });

  it("processes cash order through kitchen lifecycle: ORDERED -> PREPARING -> READY -> COMPLETED", async () => {
    const slotData = await getTodaySlots();
    const availableSlot = slotData.slots[slotData.slots.length - 1];

    const menuItem = await prisma.menuItem.findFirst({
      where: { isArchived: false, isAvailable: true, price: { lte: 35000 } },
    });

    // 1. Create Cash order
    const checkout = await checkoutOrder({
      customerName: "Budi Dapur",
      customerPhone: "081211112222",
      paymentMethod: PaymentMethod.CASH,
      pickupSlotIso: availableSlot.slotStartIso,
      items: [{ menuItemId: menuItem!.id, qty: 1 }],
      agreedToTerms: true,
    });

    expect(checkout.status).toBe(OrderStatus.ORDERED);

    // 2. Admin starts preparation: start -> PREPARING
    await prisma.$transaction(async (tx) => {
      await transitionOrder(tx, {
        orderId: checkout.orderId,
        expectedCurrentStatus: OrderStatus.ORDERED,
        nextStatus: OrderStatus.PREPARING,
        actor: "admin-cak-dul",
        note: "Mulai proses dapur",
      });
    });

    let ord = await prisma.order.findUnique({ where: { id: checkout.orderId } });
    expect(ord!.status).toBe(OrderStatus.PREPARING);

    // 3. Admin marks ready: ready -> READY
    const now = new Date();
    await prisma.$transaction(async (tx) => {
      await transitionOrder(tx, {
        orderId: checkout.orderId,
        expectedCurrentStatus: OrderStatus.PREPARING,
        nextStatus: OrderStatus.READY,
        actor: "admin-cak-dul",
        note: "Pesanan siap diambil",
        extraData: { readyAt: now },
      });
    });

    ord = await prisma.order.findUnique({ where: { id: checkout.orderId } });
    expect(ord!.status).toBe(OrderStatus.READY);
    expect(ord!.readyAt).not.toBeNull();

    // 4. Admin completes cash order: complete -> COMPLETED
    await prisma.$transaction(async (tx) => {
      await transitionOrder(tx, {
        orderId: checkout.orderId,
        expectedCurrentStatus: OrderStatus.READY,
        nextStatus: OrderStatus.COMPLETED,
        actor: "admin-cak-dul",
        note: "Kasir menerima uang tunai dan menyerahkan pesanan",
        extraData: { completedAt: new Date(), cashReceivedAt: new Date() },
      });
    });

    ord = await prisma.order.findUnique({ where: { id: checkout.orderId } });
    expect(ord!.status).toBe(OrderStatus.COMPLETED);
    expect(ord!.cashReceivedAt).not.toBeNull();
    expect(ord!.completedAt).not.toBeNull();

    // Clean up
    await prisma.orderEvent.deleteMany({ where: { orderId: checkout.orderId } });
    await prisma.orderItem.deleteMany({ where: { orderId: checkout.orderId } });
    await prisma.order.delete({ where: { id: checkout.orderId } });
  });

  it("handles No-Show transition and updates customer flag", async () => {
    const slotData = await getTodaySlots();
    const availableSlot = slotData.slots[slotData.slots.length - 1];

    const menuItem = await prisma.menuItem.findFirst({
      where: { isArchived: false, isAvailable: true, price: { lte: 35000 } },
    });

    const testPhone = "081299998888";
    // Reset test flag
    await prisma.customerFlag.deleteMany({ where: { phone: "6281299998888" } });

    const checkout = await checkoutOrder({
      customerName: "No Show Customer",
      customerPhone: testPhone,
      paymentMethod: PaymentMethod.CASH,
      pickupSlotIso: availableSlot.slotStartIso,
      items: [{ menuItemId: menuItem!.id, qty: 1 }],
      agreedToTerms: true,
    });

    // Move to PREPARING -> READY
    await prisma.$transaction(async (tx) => {
      await transitionOrder(tx, {
        orderId: checkout.orderId,
        expectedCurrentStatus: OrderStatus.ORDERED,
        nextStatus: OrderStatus.PREPARING,
        actor: "admin",
      });
      await transitionOrder(tx, {
        orderId: checkout.orderId,
        expectedCurrentStatus: OrderStatus.PREPARING,
        nextStatus: OrderStatus.READY,
        actor: "admin",
      });
    });

    // Mark NO_SHOW
    await prisma.$transaction(async (tx) => {
      await transitionOrder(tx, {
        orderId: checkout.orderId,
        expectedCurrentStatus: OrderStatus.READY,
        nextStatus: OrderStatus.NO_SHOW,
        actor: "admin",
        note: "Lewat batas ambil",
      });
    });

    const flag = await prisma.customerFlag.findUnique({
      where: { phone: "6281299998888" },
    });
    expect(flag).not.toBeNull();
    expect(flag!.noShowCount).toBe(1);
    expect(flag!.cashBlocked).toBe(false);

    // Second checkout & No-Show should block cash for this customer
    const checkout2 = await checkoutOrder({
      customerName: "No Show Customer 2",
      customerPhone: testPhone,
      paymentMethod: PaymentMethod.CASH,
      pickupSlotIso: availableSlot.slotStartIso,
      items: [{ menuItemId: menuItem!.id, qty: 1 }],
      agreedToTerms: true,
    });

    await prisma.$transaction(async (tx) => {
      await transitionOrder(tx, {
        orderId: checkout2.orderId,
        expectedCurrentStatus: OrderStatus.ORDERED,
        nextStatus: OrderStatus.PREPARING,
        actor: "admin",
      });
      await transitionOrder(tx, {
        orderId: checkout2.orderId,
        expectedCurrentStatus: OrderStatus.PREPARING,
        nextStatus: OrderStatus.READY,
        actor: "admin",
      });
      await transitionOrder(tx, {
        orderId: checkout2.orderId,
        expectedCurrentStatus: OrderStatus.READY,
        nextStatus: OrderStatus.NO_SHOW,
        actor: "admin",
      });
    });

    const flagAfterSecond = await prisma.customerFlag.findUnique({
      where: { phone: "6281299998888" },
    });
    expect(flagAfterSecond!.noShowCount).toBe(2);
    expect(flagAfterSecond!.cashBlocked).toBe(true);

    // Clean up
    await prisma.customerFlag.deleteMany({ where: { phone: "6281299998888" } });
    await prisma.orderEvent.deleteMany({ where: { orderId: { in: [checkout.orderId, checkout2.orderId] } } });
    await prisma.orderItem.deleteMany({ where: { orderId: { in: [checkout.orderId, checkout2.orderId] } } });
    await prisma.order.deleteMany({ where: { id: { in: [checkout.orderId, checkout2.orderId] } } });
  });
});
