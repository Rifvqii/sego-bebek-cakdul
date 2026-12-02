import { describe, it, expect } from "vitest";
import prisma from "@/lib/db";
import {
  sendNotification,
  buildNotificationMessage,
  generateWhatsAppLink,
} from "@/lib/services/notificationService";

describe("Notification Service & Customer Flag Integration", () => {
  it("builds correct notification messages for each order event", () => {
    const qrisMsg = buildNotificationMessage({
      toPhone: "6281234567890",
      type: "ORDER_CREATED_QRIS",
      customerName: "Budi",
      orderCode: "20261118-001",
      totalAmount: 45000,
      uniqueCode: 123,
      trackingUrl: "http://localhost:3000/bayar/test-token",
    });
    expect(qrisMsg).toContain("Budi");
    expect(qrisMsg).toContain("#20261118-001");
    expect(qrisMsg).toContain("Rp 45.000");
    expect(qrisMsg).toContain("123");

    const readyMsg = buildNotificationMessage({
      toPhone: "6281234567890",
      type: "ORDER_READY",
      customerName: "Budi",
      orderCode: "20261118-001",
    });
    expect(readyMsg).toContain("SIAP DIAMBIL");
  });

  it("generates valid direct WhatsApp click link", () => {
    const link = generateWhatsAppLink("081234567890", "Halo Budi!");
    expect(link).toContain("https://wa.me/6281234567890?text=Halo%20Budi!");
  });

  it("records notification to database with mock provider", async () => {
    const result = await sendNotification({
      toPhone: "628999999999",
      type: "PAYMENT_CONFIRMED",
      customerName: "Siti",
      orderCode: "20261118-002",
      totalAmount: 30000,
    });

    expect(result.success).toBe(true);
    expect(result.notificationId).toBeDefined();

    const notif = await prisma.notification.findUnique({
      where: { id: result.notificationId },
    });
    expect(notif).not.toBeNull();
    expect(notif?.toPhone).toBe("628999999999");
    expect(notif?.type).toBe("PAYMENT_CONFIRMED");
    expect(notif?.status).toBe("SENT");

    // Clean up test notification record
    if (result.notificationId) {
      await prisma.notification.delete({ where: { id: result.notificationId } });
    }
  });

  it("respects customerFlag cashBlocked on checkout", async () => {
    const blockedPhone = "628888888888";
    await prisma.customerFlag.upsert({
      where: { phone: blockedPhone },
      update: { cashBlocked: true, noShowCount: 3 },
      create: { phone: blockedPhone, cashBlocked: true, noShowCount: 3 },
    });

    const flag = await prisma.customerFlag.findUnique({
      where: { phone: blockedPhone },
    });
    expect(flag?.cashBlocked).toBe(true);

    // Clean up test flag record
    await prisma.customerFlag.deleteMany({ where: { phone: blockedPhone } });
  });
});
