import { describe, it, expect } from "vitest";
import { formatRupiah, normalizePhone } from "@/lib/format";
import { getTodayWibDateString, formatWibTime, TIMEZONE_WIB } from "@/lib/time";

describe("Formatting and Normalization Utilities", () => {
  it("formats currency to integer rupiah format without decimals", () => {
    expect(formatRupiah(40000)).toMatch(/Rp\s*40\.000/);
    expect(formatRupiah(0)).toMatch(/Rp\s*0/);
    expect(formatRupiah(125000)).toMatch(/Rp\s*125\.000/);
  });

  it("normalizes Indonesian phone numbers to 62xxxxxxxxxx", () => {
    expect(normalizePhone("081234567890")).toBe("6281234567890");
    expect(normalizePhone("+6281234567890")).toBe("6281234567890");
    expect(normalizePhone("6281234567890")).toBe("6281234567890");
    expect(normalizePhone("0812-3456-7890")).toBe("6281234567890");
    expect(normalizePhone(" 0857 1234 5678 ")).toBe("6285712345678");

    // Rejections
    expect(normalizePhone("")).toBeNull();
    expect(normalizePhone("12345")).toBeNull();
    expect(normalizePhone("0215551234")).toBeNull(); // Landline
    expect(normalizePhone("abcdefgh")).toBeNull();
  });

  it("formats time correctly in WIB", () => {
    // 2026-11-12T05:00:00Z is 12:00 WIB (UTC+7)
    const testUtcDate = new Date("2026-11-12T05:00:00.000Z");
    expect(formatWibTime(testUtcDate)).toBe("12:00 WIB");
    expect(getTodayWibDateString(testUtcDate)).toBe("2026-11-12");
  });
});
