import { describe, it, expect, beforeEach, afterEach } from "vitest";
import prisma from "@/lib/db";
import { checkoutOrder } from "@/lib/services/orderService";
import { PaymentMethod, OrderStatus } from "@prisma/client";
import { getTodaySlots } from "@/lib/services/slotService";
import { generateAndSendOtp, verifyOtp, isPhoneOtpVerifiedRecently } from "@/lib/services/otpService";

describe("Cash Orders & Anti-Abuse Restrictions (Tahap 7)", () => {
  const testPhone = "081255556666";
  const normalizedPhone = "6281255556666";

  beforeEach(async () => {
    await prisma.storeSettings.update({
      where: { id: 1 },
      data: { isOpenManual: true, cashEnabled: true, requireOtpForCash: false, cashMaxAmount: 100000 },
    });
    // Reset test customer flag & OTP & active orders
    await prisma.customerFlag.deleteMany({ where: { phone: normalizedPhone } });
    await prisma.otpCode.deleteMany({ where: { phone: normalizedPhone } });

    // Clean up any test orders for this phone
    const existingOrders = await prisma.order.findMany({ where: { customerPhone: normalizedPhone }, select: { id: true } });
    const orderIds = existingOrders.map((o) => o.id);
    if (orderIds.length > 0) {
      await prisma.orderEvent.deleteMany({ where: { orderId: { in: orderIds } } });
      await prisma.orderItem.deleteMany({ where: { orderId: { in: orderIds } } });
      await prisma.order.deleteMany({ where: { id: { in: orderIds } } });
    }
  });

  afterEach(async () => {
    await prisma.customerFlag.deleteMany({ where: { phone: normalizedPhone } });
    await prisma.otpCode.deleteMany({ where: { phone: normalizedPhone } });
  });

  it("blocks cash checkout when customerFlag has cashBlocked = true", async () => {
    const slotData = await getTodaySlots();
    const availableSlot = slotData.slots[slotData.slots.length - 1];

    const menuItem = await prisma.menuItem.findFirst({
      where: { isArchived: false, isAvailable: true },
    });

    // Mark customer blocked
    await prisma.customerFlag.create({
      data: {
        phone: normalizedPhone,
        noShowCount: 2,
        cashBlocked: true,
      },
    });

    await expect(
      checkoutOrder({
        customerName: "Blocked Customer",
        customerPhone: testPhone,
        paymentMethod: PaymentMethod.CASH,
        pickupSlotIso: availableSlot.slotStartIso,
        items: [{ menuItemId: menuItem!.id, qty: 1 }],
        agreedToTerms: true,
      })
    ).rejects.toThrow("Untuk pesanan ini, mohon gunakan pembayaran QRIS.");
  });

  it("blocks cash checkout when exceeding cashMaxAmount", async () => {
    const slotData = await getTodaySlots();
    const availableSlot = slotData.slots[slotData.slots.length - 1];

    const expensiveItem = await prisma.menuItem.findFirst({
      where: { isArchived: false, isAvailable: true, price: { gte: 25000 } },
    });

    // Order 10 portions of 25k+ to exceed 100,000 IDR limit
    await expect(
      checkoutOrder({
        customerName: "Big Spender",
        customerPhone: testPhone,
        paymentMethod: PaymentMethod.CASH,
        pickupSlotIso: availableSlot.slotStartIso,
        items: [{ menuItemId: expensiveItem!.id, qty: 10 }],
        agreedToTerms: true,
      })
    ).rejects.toThrow(/Total pesanan tunai melebihi batas maksimal/);
  });

  it("blocks multiple active cash orders per phone (cashMaxActivePerPhone limit)", async () => {
    const slotData = await getTodaySlots();
    const availableSlot = slotData.slots[slotData.slots.length - 1];

    const menuItem = await prisma.menuItem.findFirst({
      where: { isArchived: false, isAvailable: true, price: { lte: 35000 } },
    });

    // 1st cash order succeeds
    const order1 = await checkoutOrder({
      customerName: "Active Cash User",
      customerPhone: testPhone,
      paymentMethod: PaymentMethod.CASH,
      pickupSlotIso: availableSlot.slotStartIso,
      items: [{ menuItemId: menuItem!.id, qty: 1 }],
      agreedToTerms: true,
    });
    expect(order1.status).toBe(OrderStatus.ORDERED);

    // 2nd cash order while 1st is still active must be rejected
    await expect(
      checkoutOrder({
        customerName: "Active Cash User",
        customerPhone: testPhone,
        paymentMethod: PaymentMethod.CASH,
        pickupSlotIso: availableSlot.slotStartIso,
        items: [{ menuItemId: menuItem!.id, qty: 1 }],
        agreedToTerms: true,
      })
    ).rejects.toThrow(/masih memiliki pesanan tunai yang sedang diproses/);

    // Cleanup order 1
    await prisma.orderEvent.deleteMany({ where: { orderId: order1.orderId } });
    await prisma.orderItem.deleteMany({ where: { orderId: order1.orderId } });
    await prisma.order.delete({ where: { id: order1.orderId } });
  });

  it("handles 6-digit WhatsApp OTP generation, attempt count limits, and verification", async () => {
    // 1. Generate OTP
    const sent = await generateAndSendOtp(testPhone, "Budi OTP");
    expect(sent.success).toBe(true);
    expect(sent.debugCode).toBeDefined();
    const validCode = sent.debugCode!;

    // 2. Reject invalid code and decrement remaining attempts
    await expect(verifyOtp(testPhone, "000000")).rejects.toThrow(/Kode OTP salah/);

    // Record has attempt = 1
    let otpRecord = await prisma.otpCode.findUnique({ where: { phone: normalizedPhone } });
    expect(otpRecord!.attempts).toBe(1);

    // 3. Verify with valid code
    const verifyResult = await verifyOtp(testPhone, validCode);
    expect(verifyResult.success).toBe(true);

    const isVerified = await isPhoneOtpVerifiedRecently(testPhone);
    expect(isVerified).toBe(true);
  });
});
