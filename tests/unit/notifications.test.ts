import { describe, it, expect } from "vitest";
import {
  buildNotificationMessage,
  generateWhatsAppLink,
  getNotificationProvider,
  MockNotificationProvider,
  WaLinkNotificationProvider,
} from "@/lib/services/notificationService";

describe("Notification Service & Templates (Indonesian)", () => {
  it("formats ORDER_CREATED_QRIS with amount and unique code", () => {
    const msg = buildNotificationMessage({
      toPhone: "6281234567890",
      type: "ORDER_CREATED_QRIS",
      customerName: "Siti",
      orderCode: "A-0001",
      totalAmount: 45042,
      uniqueCode: 42,
      trackingUrl: "http://localhost:3000/bayar/test-token",
    });

    expect(msg).toContain("Siti");
    expect(msg).toContain("#A-0001");
    expect(msg).toContain("Rp 45.042");
    expect(msg).toContain("kode unik Rp 42");
    expect(msg).toContain("http://localhost:3000/bayar/test-token");
  });

  it("formats ORDER_CREATED_CASH with pickup instructions", () => {
    const msg = buildNotificationMessage({
      toPhone: "6281234567890",
      type: "ORDER_CREATED_CASH",
      customerName: "Budi",
      orderCode: "A-0002",
      totalAmount: 35000,
      trackingUrl: "http://localhost:3000/pesanan/test-token",
    });

    expect(msg).toContain("Budi");
    expect(msg).toContain("#A-0002");
    expect(msg).toContain("TUNAI (Bayar saat ambil)");
    expect(msg).toContain("Rp 35.000");
  });

  it("formats ORDER_READY with pickup announcement and cash reminder for CASH orders", () => {
    const qrisMsg = buildNotificationMessage({
      toPhone: "6281234567890",
      type: "ORDER_READY",
      paymentMethod: "QRIS",
      customerName: "Rudi",
      orderCode: "A-0003",
      totalAmount: 35000,
    });

    expect(qrisMsg).toContain("Rudi");
    expect(qrisMsg).toContain("#A-0003");
    expect(qrisMsg).toContain("SIAP DIAMBIL");
    expect(qrisMsg).not.toContain("Siapkan pembayaran tunai");

    const cashMsg = buildNotificationMessage({
      toPhone: "6281234567890",
      type: "ORDER_READY",
      paymentMethod: "CASH",
      customerName: "Rudi",
      orderCode: "A-0004",
      totalAmount: 35000,
    });

    expect(cashMsg).toContain("Siapkan pembayaran tunai");
    expect(cashMsg).toContain("Rp 35.000");
  });

  it("formats CASH_OTP with 6-digit code", () => {
    const msg = buildNotificationMessage({
      toPhone: "6281234567890",
      type: "CASH_OTP",
      customerName: "Dewi",
      otpCode: "654321",
    });

    expect(msg).toContain("Dewi");
    expect(msg).toContain("654321");
    expect(msg).toContain("5 menit");
  });

  it("generates valid WhatsApp link", () => {
    const link = generateWhatsAppLink("081234567890", "Halo Cak!");
    expect(link).toContain("https://wa.me/6281234567890");
    expect(link).toContain("Halo%20Cak!");
  });

  it("provides correct NotificationProvider instances", () => {
    expect(getNotificationProvider("mock")).toBeInstanceOf(MockNotificationProvider);
    expect(getNotificationProvider("wa-link")).toBeInstanceOf(WaLinkNotificationProvider);
    // Unknown defaults to mock
    expect(getNotificationProvider("unknown")).toBeInstanceOf(MockNotificationProvider);
  });
});
