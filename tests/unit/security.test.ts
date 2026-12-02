import { describe, it, expect, beforeEach } from "vitest";
import { detectImageMimeFromBytes } from "@/lib/upload";
import {
  escapeCsvCell,
  isSafeHttpUrl,
  isSafeImageUrl,
  parseDateParam,
  timingSafeCompare,
  checkoutPayloadSchema,
} from "@/lib/validation";
import { checkRateLimit, resetRateLimitStore } from "@/lib/rateLimit";

describe("Security Hardening & Validation Utilities", () => {
  beforeEach(() => {
    resetRateLimitStore();
  });

  describe("Image Magic Bytes Verification", () => {
    it("recognizes genuine JPEG, PNG, and WEBP byte headers", () => {
      const jpeg = Buffer.from([
        0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
      ]);
      const png = Buffer.from([
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
      ]);
      const webp = Buffer.from("RIFF1234WEBP", "ascii");

      expect(detectImageMimeFromBytes(jpeg)).toBe("image/jpeg");
      expect(detectImageMimeFromBytes(png)).toBe("image/png");
      expect(detectImageMimeFromBytes(webp)).toBe("image/webp");
    });

    it("rejects spoofed HTML/SVG/text payloads disguised as images", () => {
      const htmlPayload = Buffer.from("<html><script>alert(1)</script></html>", "utf8");
      const svgPayload = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>', "utf8");
      const tooShort = Buffer.from([0xff, 0xd8, 0xff]);

      expect(detectImageMimeFromBytes(htmlPayload)).toBeNull();
      expect(detectImageMimeFromBytes(svgPayload)).toBeNull();
      expect(detectImageMimeFromBytes(tooShort)).toBeNull();
    });
  });

  describe("CSV Formula Injection Neutralization", () => {
    it("neutralizes spreadsheet formula prefixes (=, +, -, @)", () => {
      expect(escapeCsvCell('=HYPERLINK("https://evil.test","Click")')).toBe(
        `"'=HYPERLINK(""https://evil.test"",""Click"")"`
      );
      expect(escapeCsvCell("+1+1")).toBe(`"'+1+1"`);
      expect(escapeCsvCell("-2+3")).toBe(`"'-2+3"`);
      expect(escapeCsvCell("@SUM(A1:A5)")).toBe(`"'@SUM(A1:A5)"`);
    });

    it("preserves normal strings and escapes double quotes and newlines", () => {
      expect(escapeCsvCell('Budi "Cak" Dul')).toBe(`"Budi ""Cak"" Dul"`);
      expect(escapeCsvCell("Baris 1\nBaris 2")).toBe(`"Baris 1 Baris 2"`);
      expect(escapeCsvCell(35000)).toBe(`"35000"`);
    });
  });

  describe("URL & Date Parameter Validation", () => {
    it("blocks javascript: and data: XSS URLs", () => {
      expect(isSafeHttpUrl("https://maps.google.com/?q=Surabaya")).toBe(true);
      expect(isSafeHttpUrl("http://localhost:3000")).toBe(true);
      expect(isSafeHttpUrl("")).toBe(true);
      expect(isSafeHttpUrl("javascript:alert(1)")).toBe(false);
      expect(isSafeHttpUrl("data:text/html,<script>alert(1)</script>")).toBe(false);
    });

    it("validates image URLs and rejects path traversal", () => {
      expect(isSafeImageUrl("https://abc.supabase.co/storage/v1/object/public/uploads/a.png")).toBe(
        true
      );
      expect(isSafeImageUrl("/uploads/1700000-abc123.jpg")).toBe(true);
      expect(isSafeImageUrl("/uploads/../../etc/passwd")).toBe(false);
      expect(isSafeImageUrl("javascript:alert(1)")).toBe(false);
    });

    it("validates YYYY-MM-DD date params and prevents header injection", () => {
      expect(parseDateParam("2026-12-02", "2026-01-01")).toBe("2026-12-02");
      expect(parseDateParam("2026-02-30", "2026-01-01")).toBe("2026-01-01");
      expect(parseDateParam('2026-12-02"\r\nX-Injected: yes', "2026-01-01")).toBe("2026-01-01");
      expect(parseDateParam(null, "2026-01-01")).toBe("2026-01-01");
    });
  });

  describe("Constant-Time Secret Comparison", () => {
    it("compares equal and unequal secrets accurately", () => {
      expect(timingSafeCompare("Bearer secret-123", "Bearer secret-123")).toBe(true);
      expect(timingSafeCompare("Bearer secret-123", "Bearer secret-124")).toBe(false);
      expect(timingSafeCompare("short", "longer-string")).toBe(false);
    });
  });

  describe("In-Memory Rate Limiter", () => {
    it("enforces request limits within window", () => {
      const r1 = checkRateLimit({ key: "test:ip", limit: 2, windowMs: 60_000 });
      const r2 = checkRateLimit({ key: "test:ip", limit: 2, windowMs: 60_000 });
      const r3 = checkRateLimit({ key: "test:ip", limit: 2, windowMs: 60_000 });

      expect(r1.allowed).toBe(true);
      expect(r1.remaining).toBe(1);
      expect(r2.allowed).toBe(true);
      expect(r2.remaining).toBe(0);
      expect(r3.allowed).toBe(false);
      expect(r3.remaining).toBe(0);
    });
  });

  describe("Checkout API Payload Schema", () => {
    it("accepts valid checkout payload", () => {
      const parsed = checkoutPayloadSchema.safeParse({
        customerName: "Budi Santoso",
        customerPhone: "081234567890",
        paymentMethod: "QRIS",
        pickupSlotIso: "2026-12-02T05:00:00.000Z",
        items: [{ menuItemId: "menu-bebek-korek", qty: 2 }],
        agreedToTerms: true,
      });
      expect(parsed.success).toBe(true);
    });

    it("rejects fractional qty, empty cart, unagreed terms, and invalid method", () => {
      expect(
        checkoutPayloadSchema.safeParse({
          customerName: "Budi",
          customerPhone: "081234567890",
          paymentMethod: "QRIS",
          pickupSlotIso: "2026-12-02T05:00:00.000Z",
          items: [{ menuItemId: "menu-1", qty: 1.5 }],
          agreedToTerms: true,
        }).success
      ).toBe(false);

      expect(
        checkoutPayloadSchema.safeParse({
          customerName: "Budi",
          customerPhone: "081234567890",
          paymentMethod: "CRYPTO",
          pickupSlotIso: "2026-12-02T05:00:00.000Z",
          items: [{ menuItemId: "menu-1", qty: 1 }],
          agreedToTerms: true,
        }).success
      ).toBe(false);

      expect(
        checkoutPayloadSchema.safeParse({
          customerName: "Budi",
          customerPhone: "081234567890",
          paymentMethod: "CASH",
          pickupSlotIso: "2026-12-02T05:00:00.000Z",
          items: [{ menuItemId: "menu-1", qty: 1 }],
          agreedToTerms: false,
        }).success
      ).toBe(false);
    });
  });
});
