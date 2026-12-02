import { format, toZonedTime, fromZonedTime } from "date-fns-tz";
import { id } from "date-fns/locale";

export const TIMEZONE_WIB = "Asia/Jakarta";

/**
 * Get current Date converted to WIB representation
 */
export function getNowWib(): Date {
  return toZonedTime(new Date(), TIMEZONE_WIB);
}

/**
 * Get current date string in WIB: YYYY-MM-DD
 */
export function getTodayWibDateString(date = new Date()): string {
  const zoned = toZonedTime(date, TIMEZONE_WIB);
  return format(zoned, "yyyy-MM-dd", { timeZone: TIMEZONE_WIB });
}

/**
 * Format a Date object (stored in UTC) to WIB time string (e.g. "12:30 WIB")
 */
export function formatWibTime(date: Date | string | number): string {
  const d = typeof date === "string" || typeof date === "number" ? new Date(date) : date;
  return `${format(toZonedTime(d, TIMEZONE_WIB), "HH:mm", { timeZone: TIMEZONE_WIB })} WIB`;
}

/**
 * Format Date to readable WIB date & time (e.g. "12 Nov 2026, 12:30 WIB")
 */
export function formatWibDateTime(date: Date | string | number): string {
  const d = typeof date === "string" || typeof date === "number" ? new Date(date) : date;
  return `${format(toZonedTime(d, TIMEZONE_WIB), "d MMM yyyy, HH:mm", {
    timeZone: TIMEZONE_WIB,
    locale: id,
  })} WIB`;
}

/**
 * Format Date to readable WIB date only (e.g. "Kamis, 12 November 2026")
 */
export function formatWibDateFull(date: Date | string | number): string {
  const d = typeof date === "string" || typeof date === "number" ? new Date(date) : date;
  return format(toZonedTime(d, TIMEZONE_WIB), "EEEE, d MMMM yyyy", {
    timeZone: TIMEZONE_WIB,
    locale: id,
  });
}

/**
 * Create a UTC Date object representing a specific date (YYYY-MM-DD) and time (HH:mm) in WIB
 */
export function createWibDate(dateStr: string, timeStr: string): Date {
  const dateTimeStr = `${dateStr}T${timeStr}:00`;
  return fromZonedTime(dateTimeStr, TIMEZONE_WIB);
}
