import crypto from "crypto";
import { z } from "zod";
import { PaymentMethod } from "@prisma/client";

export const DATE_PARAM_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Validate YYYY-MM-DD query param safely to prevent invalid queries & HTTP header injection
 */
export function parseDateParam(raw: string | null | undefined, fallback: string): string {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (!DATE_PARAM_REGEX.test(trimmed)) {
    return fallback;
  }
  const [y, m, d] = trimmed.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== m - 1 ||
    dt.getUTCDate() !== d
  ) {
    return fallback;
  }
  return trimmed;
}

/**
 * Allow only safe http/https URLs (prevents javascript: / data: XSS in href attributes)
 */
export function isSafeHttpUrl(raw: string | null | undefined): boolean {
  if (!raw || !raw.trim()) return true;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

/**
 * Allow only safe image URLs: https://, http://, or local /uploads/<filename> without traversal
 */
export function isSafeImageUrl(raw: string | null | undefined): boolean {
  if (!raw || !raw.trim()) return true;
  const trimmed = raw.trim();
  if (trimmed.startsWith("/uploads/")) {
    return !trimmed.includes("..") && /^\/uploads\/[a-zA-Z0-9._-]+$/.test(trimmed);
  }
  return isSafeHttpUrl(trimmed);
}

/**
 * Sanitize and quote a CSV cell to prevent CSV Formula Injection (Excel/Sheets DDE/formula execution)
 */
export function escapeCsvCell(value: string | number | null | undefined): string {
  const str = value === null || value === undefined ? "" : String(value);
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  const escaped = neutralized.replace(/"/g, '""').replace(/\r?\n/g, " ");
  return `"${escaped}"`;
}

/**
 * Constant-time string comparison to mitigate timing attacks on secrets (e.g. CRON_SECRET)
 */
export function timingSafeCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Zod schema for POST /api/orders checkout boundary validation
 */
export const checkoutPayloadSchema = z.object({
  customerName: z
    .string()
    .trim()
    .min(2, "Nama pembeli minimal 2 karakter")
    .max(100, "Nama pembeli maksimal 100 karakter"),
  customerPhone: z
    .string()
    .trim()
    .min(8, "Nomor WhatsApp tidak valid")
    .max(25, "Nomor WhatsApp terlalu panjang"),
  note: z.string().trim().max(300, "Catatan pesanan maksimal 300 karakter").optional(),
  paymentMethod: z.nativeEnum(PaymentMethod, {
    errorMap: () => ({ message: "Metode pembayaran harus QRIS atau CASH" }),
  }),
  pickupSlotIso: z.string().datetime({ message: "Format slot waktu ambil tidak valid" }),
  items: z
    .array(
      z.object({
        menuItemId: z.string().min(1, "ID menu tidak valid").max(100),
        qty: z
          .number()
          .int("Jumlah pesanan harus berupa bilangan bulat")
          .min(1, "Jumlah pesanan minimal 1 porsi")
          .max(100, "Jumlah pesanan per menu maksimal 100 porsi"),
        note: z.string().trim().max(200, "Catatan item maksimal 200 karakter").optional(),
      })
    )
    .min(1, "Keranjang pesanan masih kosong")
    .max(50, "Maksimal 50 jenis menu per pesanan"),
  agreedToTerms: z.literal(true, {
    errorMap: () => ({ message: "Anda wajib menyetujui syarat & ketentuan pemesanan" }),
  }),
});
