import prisma from "@/lib/db";
import { getStoreSettings } from "@/lib/store";
import { getNowWib, createWibDate, TIMEZONE_WIB } from "@/lib/time";
import { format, addMinutes, isBefore } from "date-fns";
import { toZonedTime } from "date-fns-tz";

export interface TimeSlot {
  slotStartIso: string; // UTC ISO string
  label: string;        // e.g. "12:15 WIB"
  timeString: string;   // e.g. "12:15"
  isPast: boolean;      // before now + minLeadMinutes
  isFull: boolean;      // activeCount >= slotCapacity
  isCashFull: boolean;  // cashCount >= cashQuotaPerSlot
  availableForQris: boolean;
  availableForCash: boolean;
  activeCount: number;
  capacity: number;
  cashCount: number;
  cashQuota: number;
}

export interface SlotsResponse {
  todayDate: string;    // YYYY-MM-DD (WIB)
  isOpen: boolean;
  storeMessage: string;
  slots: TimeSlot[];
  slotIntervalMinutes: number;
  minLeadMinutes: number;
  pickupToleranceMinutes: number;
}

/**
 * Generate all takeaway pickup slots for today (WIB)
 */
export async function getTodaySlots(): Promise<SlotsResponse> {
  const settings = await getStoreSettings();
  const nowWib = getNowWib();
  const todayStr = format(nowWib, "yyyy-MM-dd");

  const [openHour, openMinute] = settings.openTime.split(":").map(Number);
  const [closeHour, closeMinute] = settings.closeTime.split(":").map(Number);
  const safeIntervalMinutes = Math.max(5, settings.slotIntervalMinutes || 15);

  // Minimum lead time: slots must be at least now + minLeadMinutes
  const earliestAllowedTime = addMinutes(nowWib, settings.minLeadMinutes);

  // Generate slot list
  const slotList: { dateUtc: Date; timeString: string; label: string }[] = [];
  let currentSlotWib = new Date(nowWib);
  currentSlotWib.setHours(openHour, openMinute, 0, 0);

  const closeWib = new Date(nowWib);
  closeWib.setHours(closeHour, closeMinute, 0, 0);

  while (currentSlotWib <= closeWib) {
    const timeString = format(currentSlotWib, "HH:mm");
    const label = `${timeString} WIB`;
    const dateUtc = createWibDate(todayStr, timeString);

    slotList.push({
      dateUtc,
      timeString,
      label,
    });

    currentSlotWib = addMinutes(currentSlotWib, safeIntervalMinutes);
  }

  // Fetch slot usages for today from DB
  const slotDateList = slotList.map((s) => s.dateUtc);
  const usages = await prisma.slotUsage.findMany({
    where: {
      slotStart: {
        in: slotDateList,
      },
    },
  });

  const usageMap = new Map<string, { activeCount: number; cashCount: number }>();
  for (const u of usages) {
    usageMap.set(u.slotStart.toISOString(), {
      activeCount: u.activeCount,
      cashCount: u.cashCount,
    });
  }

  const slots: TimeSlot[] = slotList.map((item) => {
    const slotWib = toZonedTime(item.dateUtc, TIMEZONE_WIB);
    const isPast = isBefore(slotWib, earliestAllowedTime);

    const usage = usageMap.get(item.dateUtc.toISOString()) || {
      activeCount: 0,
      cashCount: 0,
    };

    const isFull = usage.activeCount >= settings.slotCapacity;
    const isCashFull = usage.cashCount >= settings.cashQuotaPerSlot;

    const availableForQris = !isPast && !isFull && settings.isOpenManual;
    const availableForCash =
      !isPast && !isFull && !isCashFull && settings.cashEnabled && settings.isOpenManual;

    return {
      slotStartIso: item.dateUtc.toISOString(),
      label: item.label,
      timeString: item.timeString,
      isPast,
      isFull,
      isCashFull,
      availableForQris,
      availableForCash,
      activeCount: usage.activeCount,
      capacity: settings.slotCapacity,
      cashCount: usage.cashCount,
      cashQuota: settings.cashQuotaPerSlot,
    };
  });

  return {
    todayDate: todayStr,
    isOpen: settings.isOpenManual,
    storeMessage: settings.isOpenManual
      ? "Pilih slot waktu ambil yang Anda inginkan."
      : "Toko sedang tutup sementara.",
    slots,
    slotIntervalMinutes: safeIntervalMinutes,
    minLeadMinutes: settings.minLeadMinutes,
    pickupToleranceMinutes: settings.pickupToleranceMinutes,
  };
}
