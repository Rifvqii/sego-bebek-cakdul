import { describe, it, expect } from "vitest";
import { getTodaySlots } from "@/lib/services/slotService";
import prisma from "@/lib/db";

describe("Time Slot Generation and Management", () => {
  it("generates slots within store operational hours today", async () => {
    const data = await getTodaySlots();

    expect(data.slots.length).toBeGreaterThan(0);
    expect(data.slotIntervalMinutes).toBe(15);
    expect(data.minLeadMinutes).toBe(20);

    const firstSlot = data.slots[0];
    expect(firstSlot.timeString).toBe("09:00");
    expect(firstSlot.label).toBe("09:00 WIB");

    const lastSlot = data.slots[data.slots.length - 1];
    expect(lastSlot.timeString).toBe("20:00");
    expect(lastSlot.label).toBe("20:00 WIB");
  });

  it("marks slot full when activeCount reaches slotCapacity", async () => {
    const data = await getTodaySlots();
    const testSlot = data.slots.find((s) => !s.isPast) || data.slots[data.slots.length - 1];

    // Simulate slot reaching capacity
    const slotDate = new Date(testSlot.slotStartIso);
    await prisma.slotUsage.deleteMany({
      where: { slotStart: slotDate },
    });
    await prisma.slotUsage.create({
      data: { slotStart: slotDate, activeCount: 5, cashCount: 2 },
    });

    const refreshedData = await getTodaySlots();
    const checked = refreshedData.slots.find((s) => s.slotStartIso === testSlot.slotStartIso);

    expect(checked).toBeDefined();
    expect(checked!.isFull).toBe(true);
    expect(checked!.availableForQris).toBe(false);
    expect(checked!.availableForCash).toBe(false);

    // Clean up
    await prisma.slotUsage.deleteMany({
      where: { slotStart: slotDate },
    });
  });
});
