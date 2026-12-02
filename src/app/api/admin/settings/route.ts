import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/db";
import { getSession } from "@/lib/session";
import { getStoreSettings } from "@/lib/store";

const updateSettingsSchema = z.object({
  storeName: z.string().min(1, "Nama toko wajib diisi"),
  address: z.string().optional().nullable(),
  mapsUrl: z.string().optional().nullable(),
  contactWhatsapp: z.string().optional().nullable(),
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
  termsText: z.string().optional().nullable(),
});

export async function GET() {
  const session = await getSession();
  if (!session.isLoggedIn) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Sesi tidak valid" } },
      { status: 401 }
    );
  }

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
  const session = await getSession();
  if (!session.isLoggedIn) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Sesi tidak valid" } },
      { status: 401 }
    );
  }

  try {
    const body = await req.json();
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
