import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/db";
import { requireAdminSession } from "@/lib/session";
import { getStoreSettings } from "@/lib/store";
import { isSafeHttpUrl } from "@/lib/validation";

const updateSettingsSchema = z
  .object({
    storeName: z.string().trim().min(1, "Nama toko wajib diisi").max(150),
    address: z.string().trim().max(300).optional().nullable(),
    mapsUrl: z
      .string()
      .trim()
      .max(500)
      .refine((val) => isSafeHttpUrl(val), "Tautan Google Maps harus diawali http:// atau https://")
      .optional()
      .nullable(),
    contactWhatsapp: z.string().trim().max(25).optional().nullable(),
    isOpenManual: z.boolean(),
    openTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, "Format jam buka harus HH:mm"),
    closeTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, "Format jam tutup harus HH:mm"),
    slotIntervalMinutes: z.number().int().min(5).max(60),
    slotCapacity: z.number().int().min(1).max(50),
    minLeadMinutes: z.number().int().min(5).max(120),
    lastOrderBeforeClose: z.number().int().min(0).max(180),
    qrisPayWindowMinutes: z.number().int().min(5).max(60),
    pickupToleranceMinutes: z.number().int().min(5).max(180),
    cashEnabled: z.boolean(),
    cashMaxAmount: z.number().int().min(10000).max(1000000),
    cashMaxActivePerPhone: z.number().int().min(1).max(10),
    cashQuotaPerSlot: z.number().int().min(1).max(50),
    cashBlockAfterNoShows: z.number().int().min(1).max(10),
    requireOtpForCash: z.boolean(),
    termsText: z.string().max(3000).optional().nullable(),
  })
  .refine((data) => data.openTime < data.closeTime, {
    message: "Jam buka harus lebih awal daripada jam tutup",
    path: ["closeTime"],
  })
  .refine((data) => data.cashQuotaPerSlot <= data.slotCapacity, {
    message: "Kuota pesanan tunai per slot tidak boleh melebihi kapasitas total slot",
    path: ["cashQuotaPerSlot"],
  });

export async function GET() {
  const { errorResponse } = await requireAdminSession();
  if (errorResponse) return errorResponse;

  try {
    const settings = await getStoreSettings();
    return NextResponse.json(settings);
  } catch (error) {
    console.error("Error fetching settings:", error);
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Gagal memuat pengaturan toko" } },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const { errorResponse } = await requireAdminSession();
  if (errorResponse) return errorResponse;

  try {
    const body = await req.json().catch(() => null);
    const parsed = updateSettingsSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: parsed.error.errors[0]?.message || "Input pengaturan tidak valid",
          },
        },
        { status: 400 }
      );
    }

    const updated = await prisma.storeSettings.update({
      where: { id: 1 },
      data: parsed.data,
    });

    return NextResponse.json(updated);
  } catch (error) {
    console.error("Error updating settings:", error);
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Gagal menyimpan pengaturan" } },
      { status: 500 }
    );
  }
}
