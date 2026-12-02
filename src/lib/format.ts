/**
 * Format integer rupiah to display format (e.g., Rp 40.000)
 */
export function formatRupiah(amount: number): string {
  const formatted = new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);

  // Normalize non-breaking space and format to "Rp 40.000"
  return formatted.replace(/\u00a0/g, " ");
}

/**
 * Normalize Indonesian WhatsApp number to format 62xxxxxxxxxx
 * Accepts: 08..., +62..., 62...
 * Rejects invalid format or length (< 10 or > 15 digits)
 */
export function normalizePhone(raw: string): string | null {
  if (!raw) return null;

  // Remove non-digit characters
  let cleaned = raw.replace(/\D/g, "");

  if (cleaned.startsWith("0")) {
    cleaned = "62" + cleaned.slice(1);
  } else if (cleaned.startsWith("8")) {
    cleaned = "62" + cleaned;
  }

  // Indonesian mobile numbers start with 628 and have 10 to 15 digits total
  if (/^628\d{7,12}$/.test(cleaned)) {
    return cleaned;
  }

  return null;
}
