import crypto from "crypto";
import prisma from "@/lib/db";
import bcrypt from "bcryptjs";
import { normalizePhone } from "@/lib/format";
import { sendNotification } from "@/lib/services/notificationService";

const OTP_EXPIRY_MINUTES = 5;
const MAX_OTP_ATTEMPTS = 3;
const OTP_VERIFICATION_VALIDITY_MINUTES = 15;

export interface SendOtpResult {
  success: boolean;
  message: string;
  expiresInSeconds: number;
  debugCode?: string; // only returned in development / non-production
}

export interface VerifyOtpResult {
  success: boolean;
  message: string;
}

/**
 * Generate a cryptographically secure 6-digit OTP code, hash it, save to DB, and send via NotificationProvider
 */
export async function generateAndSendOtp(
  rawPhone: string,
  customerName = "Pelanggan"
): Promise<SendOtpResult> {
  const phone = normalizePhone(rawPhone);
  if (!phone) {
    throw new Error("Nomor WhatsApp tidak valid");
  }

  // Check if customer is cash blocked
  const flag = await prisma.customerFlag.findUnique({
    where: { phone },
  });
  if (flag?.cashBlocked) {
    throw new Error("Untuk nomor ini, mohon gunakan metode pembayaran QRIS.");
  }

  // Cryptographically secure 6-digit code
  const codeStr = crypto.randomInt(100000, 1000000).toString();

  // Hash code
  const codeHash = await bcrypt.hash(codeStr, 10);
  const expiresAt = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);

  // Upsert OtpCode in database
  await prisma.otpCode.upsert({
    where: { phone },
    update: {
      codeHash,
      attempts: 0,
      expiresAt,
      verifiedAt: null,
    },
    create: {
      phone,
      codeHash,
      attempts: 0,
      expiresAt,
      verifiedAt: null,
    },
  });

  // Dispatch via NotificationProvider
  await sendNotification({
    toPhone: phone,
    type: "CASH_OTP",
    customerName,
    otpCode: codeStr,
  });

  if (process.env.NODE_ENV !== "production") {
    console.log(`[OTP GENERATED] Phone: ${phone} | Code: ${codeStr} | Expires in: ${OTP_EXPIRY_MINUTES}m`);
  }

  return {
    success: true,
    message: `Kode verifikasi telah dikirimkan ke WhatsApp ${phone}`,
    expiresInSeconds: OTP_EXPIRY_MINUTES * 60,
    debugCode: process.env.NODE_ENV !== "production" ? codeStr : undefined,
  };
}

/**
 * Verify customer-entered 6-digit OTP against database hash with atomic attempt reservation
 */
export async function verifyOtp(rawPhone: string, inputCode: string): Promise<VerifyOtpResult> {
  const phone = normalizePhone(rawPhone);
  if (!phone) {
    throw new Error("Nomor WhatsApp tidak valid");
  }

  const cleanCode = (inputCode || "").trim();
  if (!cleanCode || cleanCode.length !== 6 || !/^\d{6}$/.test(cleanCode)) {
    throw new Error("Kode OTP harus terdiri dari 6 digit angka");
  }

  const record = await prisma.otpCode.findUnique({
    where: { phone },
  });

  if (!record) {
    throw new Error("Kode verifikasi belum dikirimkan atau telah kedaluwarsa. Silakan minta kode baru.");
  }

  const now = new Date();

  // Check expiry
  if (now > record.expiresAt) {
    throw new Error("Kode verifikasi telah kedaluwarsa. Silakan minta kode baru.");
  }

  // Atomically reserve an attempt slot before bcrypt.compare to prevent parallel brute-force race
  const reserved = await prisma.otpCode.updateMany({
    where: {
      phone,
      attempts: { lt: MAX_OTP_ATTEMPTS },
      expiresAt: { gte: now },
    },
    data: {
      attempts: { increment: 1 },
    },
  });

  if (reserved.count === 0) {
    throw new Error(
      `Batas percobaan kode OTP (${MAX_OTP_ATTEMPTS}x) telah terlampaui atau kode kedaluwarsa. Silakan minta kode baru.`
    );
  }

  // Compare hash
  const isValid = await bcrypt.compare(cleanCode, record.codeHash);

  if (!isValid) {
    const updated = await prisma.otpCode.findUnique({ where: { phone }, select: { attempts: true } });
    const remaining = Math.max(0, MAX_OTP_ATTEMPTS - (updated?.attempts ?? MAX_OTP_ATTEMPTS));
    throw new Error(
      remaining > 0
        ? `Kode OTP salah. Sisa kesempatan mencoba: ${remaining} kali.`
        : `Kode OTP salah. Batas percobaan habis, silakan minta kode baru.`
    );
  }

  // Mark verified
  await prisma.otpCode.update({
    where: { phone },
    data: {
      verifiedAt: now,
      attempts: 0,
    },
  });

  return {
    success: true,
    message: "Nomor WhatsApp berhasil diverifikasi!",
  };
}

/**
 * Check if phone has been successfully verified via OTP within the last 15 minutes
 */
export async function isPhoneOtpVerifiedRecently(rawPhone: string): Promise<boolean> {
  const phone = normalizePhone(rawPhone);
  if (!phone) return false;

  const record = await prisma.otpCode.findUnique({
    where: { phone },
  });

  if (!record || !record.verifiedAt) {
    return false;
  }

  const windowMs = OTP_VERIFICATION_VALIDITY_MINUTES * 60 * 1000;
  return Date.now() - record.verifiedAt.getTime() <= windowMs;
}
