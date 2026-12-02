import { describe, it, expect, beforeAll } from "vitest";
import prisma from "@/lib/db";
import { checkoutOrder } from "@/lib/services/orderService";
import { PaymentMethod, OrderStatus } from "@prisma/client";
import { getTodaySlots } from "@/lib/services/slotService";
import { transitionOrder } from "@/lib/state-machine/orderStateMachine";
import { addMinutes } from "date-fns";

describe("QRIS Manual Payment & Validation Workflow", () => {
  beforeAll(async () => {
    await prisma.storeSettings.update({
      where: { id: 1 },
      data: { isOpenManual: true },
    });
  });

  it("handles customer claim, expiry extension, and seller validation", async () => {
    // 1. Create a QRIS order
    const slotData = await getTodaySlots();
    const availableSlot = slotData.slots[slotData.slots.length - 1];

    const menuItem = await prisma.menuItem.findFirst({
      where: { isArchived: false, isAvailable: true, stock: { gt: 5 } },
    });

    const checkout = await checkoutOrder({
      customerName: "Pembeli QRIS",
      customerPhone: "081298765432",
      paymentMethod: PaymentMethod.QRIS,
      pickupSlotIso: availableSlot.slotStartIso,
      items: [{ menuItemId: menuItem!.id, qty: 1 }],
      agreedToTerms: true,
    });

    expect(checkout.status).toBe(OrderStatus.PENDING_PAYMENT);

    const initialOrder = await prisma.order.findUnique({
      where: { id: checkout.orderId },
    });
    expect(initialOrder!.pendingAmountKey).not.toBeNull();
    const initialExpiry = initialOrder!.expiresAt!;

    // 2. Customer claims payment: "Saya sudah bayar"
    const now = new Date();
    const extendedExpiry = addMinutes(now, 15);

    await prisma.$transaction(async (tx) => {
      await transitionOrder(tx, {
        orderId: checkout.orderId,
        expectedCurrentStatus: OrderStatus.PENDING_PAYMENT,
        nextStatus: OrderStatus.PENDING_VALIDATION,
        actor: "customer",
        note: "Pelanggan klik saya sudah bayar",
        extraData: {
          paidClaimedAt: now,
          expiresAt: extendedExpiry,
        },
      });
    });

    const claimedOrder = await prisma.order.findUnique({
      where: { id: checkout.orderId },
    });
    expect(claimedOrder!.status).toBe(OrderStatus.PENDING_VALIDATION);
    expect(claimedOrder!.paidClaimedAt).not.toBeNull();
    expect(claimedOrder!.expiresAt!.getTime()).toBeGreaterThanOrEqual(initialExpiry.getTime());

    // 3. Admin marks "Uang belum masuk"
    await prisma.$transaction(async (tx) => {
      await transitionOrder(tx, {
        orderId: checkout.orderId,
        expectedCurrentStatus: OrderStatus.PENDING_VALIDATION,
        nextStatus: OrderStatus.PAYMENT_NOT_RECEIVED,
        actor: "admin-cak-dul",
        note: "Mutasi belum ada",
      });
    });

    const notReceivedOrder = await prisma.order.findUnique({
      where: { id: checkout.orderId },
    });
    expect(notReceivedOrder!.status).toBe(OrderStatus.PAYMENT_NOT_RECEIVED);

    // 4. Admin confirms payment: "Konfirmasi pembayaran"
    await prisma.$transaction(async (tx) => {
      await transitionOrder(tx, {
        orderId: checkout.orderId,
        expectedCurrentStatus: OrderStatus.PAYMENT_NOT_RECEIVED,
        nextStatus: OrderStatus.PAID,
        actor: "admin-cak-dul",
        note: "Uang sudah masuk ke rekening",
        extraData: {
          validatedAt: new Date(),
          validatedById: "admin-cak-dul",
        },
      });
    });

    const paidOrder = await prisma.order.findUnique({
      where: { id: checkout.orderId },
    });
    expect(paidOrder!.status).toBe(OrderStatus.PAID);
    expect(paidOrder!.validatedAt).not.toBeNull();
    expect(paidOrder!.pendingAmountKey).toBeNull(); // Unique key is freed!

    // Cleanup
    await prisma.slotUsage.update({
      where: { slotStart: new Date(availableSlot.slotStartIso) },
      data: { activeCount: { decrement: 1 } },
    });
    await prisma.orderEvent.deleteMany({ where: { orderId: checkout.orderId } });
    await prisma.orderItem.deleteMany({ where: { orderId: checkout.orderId } });
    await prisma.order.delete({ where: { id: checkout.orderId } });
  });
});
