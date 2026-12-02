import prisma from "@/lib/db";
import { getNowWib, TIMEZONE_WIB } from "@/lib/time";
import { format, parse, set, isBefore, isAfter, subMinutes } from "date-fns";
import { toZonedTime } from "date-fns-tz";

export interface StoreStatus {
  isOpen: boolean;
  message: string;
  openTime: string;
  closeTime: string;
  storeName: string;
  address: string | null;
  mapsUrl: string | null;
  contactWhatsapp: string | null;
  cashEnabled: boolean;
  cashMaxAmount: number;
  requireOtpForCash: boolean;
  termsText: string | null;
}

export async function getStoreSettings() {
  let settings = await prisma.storeSettings.findUnique({
    where: { id: 1 },
  });

  if (!settings) {
    settings = await prisma.storeSettings.create({
      data: { id: 1 },
    });
  }

  return settings;
}

export async function checkStoreOpen(): Promise<StoreStatus> {
  const settings = await getStoreSettings();

  const baseStatus = {
    openTime: settings.openTime,
    closeTime: settings.closeTime,
    storeName: settings.storeName,
    address: settings.address,
    mapsUrl: settings.mapsUrl,
    contactWhatsapp: settings.contactWhatsapp,
    cashEnabled: settings.cashEnabled,
    cashMaxAmount: settings.cashMaxAmount,
    requireOtpForCash: settings.requireOtpForCash,
    termsText: settings.termsText,
  };

  // 1. Check manual emergency close switch
  if (!settings.isOpenManual) {
    return {
      ...baseStatus,
      isOpen: false,
      message: "Toko sedang tutup sementara oleh penjual.",
    };
  }

  // 2. Check operational hours in WIB
  const nowWib = getNowWib();
  const todayStr = format(nowWib, "yyyy-MM-dd");

  const [openHour, openMinute] = settings.openTime.split(":").map(Number);
  const [closeHour, closeMinute] = settings.closeTime.split(":").map(Number);

  const openDateTime = set(nowWib, {
    hours: openHour,
    minutes: openMinute,
    seconds: 0,
    milliseconds: 0,
  });

  const closeDateTime = set(nowWib, {
    hours: closeHour,
    minutes: closeMinute,
    seconds: 0,
    milliseconds: 0,
  });

  const lastOrderTime = subMinutes(closeDateTime, settings.lastOrderBeforeClose);

  if (isBefore(nowWib, openDateTime)) {
    return {
      ...baseStatus,
      isOpen: false,
      message: `Toko belum buka. Jam operasional hari ini: ${settings.openTime} - ${settings.closeTime} WIB.`,
    };
  }

  if (isAfter(nowWib, lastOrderTime)) {
    return {
      ...baseStatus,
      isOpen: false,
      message: `Penerimaan pesanan online hari ini telah ditutup (${settings.lastOrderBeforeClose} menit sebelum jam operasional berakhir: ${settings.closeTime} WIB).`,
    };
  }

  return {
    ...baseStatus,
    isOpen: true,
    message: "Toko sedang buka dan siap menerima pesanan.",
  };
}
