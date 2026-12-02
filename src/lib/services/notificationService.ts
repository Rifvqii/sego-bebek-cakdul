import prisma from "@/lib/db";
import { formatRupiah } from "@/lib/format";
import { formatWibTime } from "@/lib/time";

const EXTERNAL_PROVIDER_TIMEOUT_MS = 10_000;

export type NotificationType =
  | "ORDER_CREATED_QRIS"
  | "PAYMENT_CONFIRMED"
  | "PAYMENT_NOT_RECEIVED"
  | "ORDER_CREATED_CASH"
  | "ORDER_READY"
  | "ORDER_EXPIRED"
  | "CASH_OTP";

export interface NotificationPayload {
  orderId?: string;
  toPhone: string;
  type: NotificationType;
  paymentMethod?: "QRIS" | "CASH";
  customerName?: string;
  orderCode?: string;
  pickupSlot?: string | Date;
  totalAmount?: number;
  uniqueCode?: number;
  itemsSummary?: string;
  trackingUrl?: string;
  customMessage?: string;
  otpCode?: string;
}

export interface SendResult {
  success: boolean;
  provider: string;
  notificationId?: string;
  message: string;
  waLink: string;
  externalId?: string;
  error?: string;
}

export interface INotificationProvider {
  name: string;
  send(payload: NotificationPayload, message: string): Promise<SendResult>;
}

/**
 * Generate formatted notification message text in polite Indonesian
 */
export function buildNotificationMessage(payload: NotificationPayload): string {
  const {
    customerName = "Pelanggan",
    orderCode = "",
    type,
    paymentMethod,
    pickupSlot,
    totalAmount,
    uniqueCode,
    trackingUrl,
    customMessage,
    otpCode,
  } = payload;

  const slotStr = pickupSlot ? formatWibTime(pickupSlot) : "";
  const totalStr = totalAmount ? formatRupiah(totalAmount) : "";

  switch (type) {
    case "ORDER_CREATED_QRIS":
      return (
        `Halo ${customerName}, pesanan Anda *#${orderCode}* di *Sego Bebek Cak Dul* telah tercatat!\n\n` +
        `Total Pembayaran: *${totalStr}*` +
        (uniqueCode ? ` (termasuk kode unik Rp ${uniqueCode})` : "") +
        `\nPerkiraan Waktu Ambil: *${slotStr || "-"}*\n\n` +
        `Silakan transfer sesuai nominal persis dan konfirmasi pembayaran di halaman berikut:\n${trackingUrl || ""}\n\n` +
        `Pesanan akan diproses dapur setelah pembayaran diverifikasi. Terima kasih!`
      );

    case "PAYMENT_CONFIRMED":
      return (
        `Halo ${customerName}, pembayaran pesanan *#${orderCode}* sebesar *${totalStr}* telah *BERHASIL DIVERIFIKASI*!\n\n` +
        `Pesanan Anda sekarang masuk ke antrean dapur untuk disiapkan.\n` +
        `Waktu Pengambilan: *${slotStr || "-"}*\n\n` +
        `Pantau status pesanan Anda di:\n${trackingUrl || ""}`
      );

    case "PAYMENT_NOT_RECEIVED":
      return (
        `Halo ${customerName}, kami belum menemukan mutasi pembayaran untuk pesanan *#${orderCode}* sebesar *${totalStr}*.\n\n` +
        `Pastikan Anda mentransfer sesuai nominal persis ke rekening/QRIS toko kami.\n` +
        `Jika sudah transfer, mohon unggah bukti transfer di tautan berikut atau hubungi kasir:\n${trackingUrl || ""}`
      );

    case "ORDER_CREATED_CASH":
      return (
        `Halo ${customerName}, pesanan Anda *#${orderCode}* di *Sego Bebek Cak Dul* telah dikonfirmasi!\n\n` +
        `Metode Pembayaran: *TUNAI (Bayar saat ambil)*\n` +
        `Total Tagihan: *${totalStr}*\n` +
        `Waktu Pengambilan: *${slotStr || "-"}*\n\n` +
        `Mohon siapkan uang pas saat mengambil pesanan di outlet.\n` +
        `Lacak status pesanan Anda:\n${trackingUrl || ""}`
      );

    case "ORDER_READY":
      return (
        `🎉 Halo ${customerName}, pesanan *#${orderCode}* sudah *SIAP DIAMBIL*!\n\n` +
        `Silakan menuju outlet *Sego Bebek Cak Dul* dan tunjukkan kode pesanan *#${orderCode}* kepada kasir.\n` +
        (totalAmount && paymentMethod === "CASH"
          ? `Siapkan pembayaran tunai: *${totalStr}*\n\n`
          : `\n`) +
        `Terima kasih sudah memesan!`
      );

    case "ORDER_EXPIRED":
      return (
        `Halo ${customerName}, pesanan *#${orderCode}* telah *KEDALUWARSA* karena batas waktu pembayaran telah habis.\n\n` +
        `Stok menu dan slot pengambilan telah dikembalikan. Anda dapat membuat pesanan baru kapan saja. Terima kasih!`
      );

    case "CASH_OTP":
      return (
        `Halo ${customerName}, kode verifikasi pesanan tunai Anda di *Sego Bebek Cak Dul* adalah: *${otpCode}*\n\n` +
        `Kode ini berlaku selama 5 menit. Jangan berikan kode ini kepada siapa pun untuk keamanan pesanan Anda.`
      );

    default:
      return customMessage || `Notifikasi pesanan #${orderCode} dari Sego Bebek Cak Dul.`;
  }
}

/**
 * Generate direct WhatsApp web/app link
 */
export function generateWhatsAppLink(phone: string, message: string): string {
  const cleanPhone = phone.replace(/\D/g, "");
  const formattedPhone = cleanPhone.startsWith("0")
    ? `62${cleanPhone.slice(1)}`
    : cleanPhone;
  return `https://wa.me/${formattedPhone}?text=${encodeURIComponent(message)}`;
}

/**
 * Default Mock Provider: records to database Notification table and logs safely in non-production
 */
export class MockNotificationProvider implements INotificationProvider {
  name = "mock";

  async send(payload: NotificationPayload, message: string): Promise<SendResult> {
    const waLink = generateWhatsAppLink(payload.toPhone, message);
    try {
      const record = await prisma.notification.create({
        data: {
          orderId: payload.orderId || null,
          toPhone: payload.toPhone,
          type: payload.type,
          // Avoid persisting plaintext OTP codes in Notification logs
          message: payload.type === "CASH_OTP" ? "[OTP MESSAGE REDACTED]" : message,
          provider: "mock",
          status: "SENT",
        },
      });

      if (process.env.NODE_ENV !== "production") {
        console.log(`[Notification MOCK] To: ${payload.toPhone} | Type: ${payload.type}`);
      }

      return {
        success: true,
        provider: "mock",
        notificationId: record.id,
        message,
        waLink,
      };
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : "Unknown error";
      console.error("Failed to record mock notification:", error);
      return {
        success: false,
        provider: "mock",
        message,
        waLink,
        error: errMsg,
      };
    }
  }
}

/**
 * WA Link Provider: saves notification and produces manual click link
 */
export class WaLinkNotificationProvider implements INotificationProvider {
  name = "wa-link";

  async send(payload: NotificationPayload, message: string): Promise<SendResult> {
    const waLink = generateWhatsAppLink(payload.toPhone, message);
    try {
      const record = await prisma.notification.create({
        data: {
          orderId: payload.orderId || null,
          toPhone: payload.toPhone,
          type: payload.type,
          message: payload.type === "CASH_OTP" ? "[OTP MESSAGE REDACTED]" : message,
          provider: "wa-link",
          status: "READY_TO_SEND",
        },
      });

      return {
        success: true,
        provider: "wa-link",
        notificationId: record.id,
        message,
        waLink,
      };
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : "Unknown error";
      return {
        success: false,
        provider: "wa-link",
        message,
        waLink,
        error: errMsg,
      };
    }
  }
}

/**
 * Fonnte API Provider (Ready for production via FONNTE_TOKEN)
 */
export class FonnteNotificationProvider implements INotificationProvider {
  name = "fonnte";

  async send(payload: NotificationPayload, message: string): Promise<SendResult> {
    const waLink = generateWhatsAppLink(payload.toPhone, message);
    const token = process.env.FONNTE_TOKEN;

    if (!token) {
      console.warn("[Fonnte] FONNTE_TOKEN not set, fallback to mock");
      const mock = new MockNotificationProvider();
      return mock.send(payload, message);
    }

    try {
      const response = await fetch("https://api.fonnte.com/send", {
        method: "POST",
        headers: {
          Authorization: token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          target: payload.toPhone,
          message,
        }),
        signal: AbortSignal.timeout(EXTERNAL_PROVIDER_TIMEOUT_MS),
      });

      const resJson = await response.json().catch(() => ({}));
      const isSuccess = response.ok && resJson.status === true;

      const record = await prisma.notification.create({
        data: {
          orderId: payload.orderId || null,
          toPhone: payload.toPhone,
          type: payload.type,
          message: payload.type === "CASH_OTP" ? "[OTP MESSAGE REDACTED]" : message,
          provider: "fonnte",
          status: isSuccess ? "SENT" : "FAILED",
        },
      });

      return {
        success: isSuccess,
        provider: "fonnte",
        notificationId: record.id,
        externalId: resJson.id || undefined,
        message,
        waLink,
      };
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : "Unknown error";
      console.error("[Fonnte] Failed to send:", error);
      return {
        success: false,
        provider: "fonnte",
        message,
        waLink,
        error: errMsg,
      };
    }
  }
}

/**
 * WhatsApp Cloud API Provider (Ready for production via WA_CLOUD_API_TOKEN)
 */
export class WhatsAppCloudApiProvider implements INotificationProvider {
  name = "whatsapp-cloud";

  async send(payload: NotificationPayload, message: string): Promise<SendResult> {
    const waLink = generateWhatsAppLink(payload.toPhone, message);
    const token = process.env.WA_CLOUD_API_TOKEN;
    const phoneId = process.env.WA_PHONE_NUMBER_ID;

    if (!token || !phoneId) {
      console.warn("[WhatsAppCloud] Credentials not configured, fallback to mock");
      const mock = new MockNotificationProvider();
      return mock.send(payload, message);
    }

    try {
      const cleanPhone = payload.toPhone.replace(/\D/g, "");
      const response = await fetch(`https://graph.facebook.com/v19.0/${phoneId}/messages`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to: cleanPhone,
          type: "text",
          text: { body: message },
        }),
        signal: AbortSignal.timeout(EXTERNAL_PROVIDER_TIMEOUT_MS),
      });

      const resJson = await response.json().catch(() => ({}));
      const isSuccess = response.ok && !!resJson.messages?.[0]?.id;

      const record = await prisma.notification.create({
        data: {
          orderId: payload.orderId || null,
          toPhone: payload.toPhone,
          type: payload.type,
          message: payload.type === "CASH_OTP" ? "[OTP MESSAGE REDACTED]" : message,
          provider: "whatsapp-cloud",
          status: isSuccess ? "SENT" : "FAILED",
        },
      });

      return {
        success: isSuccess,
        provider: "whatsapp-cloud",
        notificationId: record.id,
        externalId: resJson.messages?.[0]?.id,
        message,
        waLink,
      };
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : "Unknown error";
      console.error("[WhatsAppCloud] Failed to send:", error);
      return {
        success: false,
        provider: "whatsapp-cloud",
        message,
        waLink,
        error: errMsg,
      };
    }
  }
}

/**
 * Factory to get active notification provider based on environment or parameter
 */
export function getNotificationProvider(providerType?: string): INotificationProvider {
  const selected = (
    providerType ||
    process.env.NOTIFICATION_PROVIDER ||
    process.env.WA_PROVIDER ||
    "mock"
  ).toLowerCase();

  switch (selected) {
    case "wa-link":
      return new WaLinkNotificationProvider();
    case "fonnte":
      return new FonnteNotificationProvider();
    case "whatsapp-cloud":
      return new WhatsAppCloudApiProvider();
    case "mock":
    default:
      return new MockNotificationProvider();
  }
}

/**
 * Send notification through the configured notification provider
 */
export async function sendNotification(
  payload: NotificationPayload,
  providerOverride?: string
): Promise<SendResult> {
  const provider = getNotificationProvider(providerOverride);
  const message = buildNotificationMessage(payload);
  return provider.send(payload, message);
}
