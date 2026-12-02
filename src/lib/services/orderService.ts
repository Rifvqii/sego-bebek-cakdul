import prisma from "@/lib/db";
import { PaymentMethod, OrderStatus } from "@prisma/client";
import { normalizePhone } from "@/lib/format";
import { getTodayWibDateString } from "@/lib/time";
import { getStoreSettings } from "@/lib/store";
import { nanoid } from "nanoid";
import { addMinutes } from "date-fns";
import { sendNotification } from "@/lib/services/notificationService";
import { isPhoneOtpVerifiedRecently } from "@/lib/services/otpService";

export interface CheckoutItemInput {
  menuItemId: string;
  qty: number;
  note?: string;
}

export interface CheckoutPayload {
  customerName: string;
  customerPhone: string;
  note?: string;
  paymentMethod: PaymentMethod;
  pickupSlotIso: string; // ISO string of UTC Date
  items: CheckoutItemInput[];
  agreedToTerms: boolean;
}

export interface CheckoutResult {
  orderId: string;
  token: string;
  code: string;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  totalAmount: number;
  expiresAt: string | null;
}

export async function checkoutOrder(payload: CheckoutPayload): Promise<CheckoutResult> {
  // 1. Validation
  if (!payload.agreedToTerms) {
    throw new Error("Anda wajib menyetujui syarat & ketentuan pemesanan");
  }

  const customerName = payload.customerName?.trim();
  if (!customerName || customerName.length < 2) {
    throw new Error("Nama pembeli minimal 2 karakter");
  }

  const normalizedPhone = normalizePhone(payload.customerPhone);
  if (!normalizedPhone) {
    throw new Error("Nomor WhatsApp tidak valid (format: 08... atau 62...)");
  }

  if (
    payload.paymentMethod !== PaymentMethod.QRIS &&
    payload.paymentMethod !== PaymentMethod.CASH
  ) {
    throw new Error("Metode pembayaran tidak valid");
  }

  if (!payload.items || payload.items.length === 0) {
    throw new Error("Keranjang pesanan masih kosong");
  }

  const pickupSlot = new Date(payload.pickupSlotIso);
  if (isNaN(pickupSlot.getTime())) {
    throw new Error("Slot waktu ambil tidak valid");
  }

  // Merge duplicate menuItemId entries so stock validation cannot be bypassed by splitting rows
  const mergedInputMap = new Map<string, { menuItemId: string; qty: number; note: string | null }>();
  for (const input of payload.items) {
    if (!Number.isInteger(input.qty) || input.qty <= 0 || input.qty > 100) {
      throw new Error("Jumlah pesanan harus bilangan bulat antara 1 sampai 100 porsi");
    }
    const existing = mergedInputMap.get(input.menuItemId);
    const trimmedNote = input.note?.trim() || null;
    if (existing) {
      existing.qty += input.qty;
      if (trimmedNote) {
        existing.note = existing.note ? `${existing.note}; ${trimmedNote}` : trimmedNote;
      }
    } else {
      mergedInputMap.set(input.menuItemId, {
        menuItemId: input.menuItemId,
        qty: input.qty,
        note: trimmedNote,
      });
    }
  }
  const normalizedItems = Array.from(mergedInputMap.values());

  // 2. Fetch Store Settings
  const settings = await getStoreSettings();
  if (!settings.isOpenManual) {
    throw new Error("Toko sedang tutup sementara");
  }

  // 3. Server-side Menu & Price Recalculation
  const uniqueItemIds = normalizedItems.map((i) => i.menuItemId);
  const menuItems = await prisma.menuItem.findMany({
    where: {
      id: { in: uniqueItemIds },
      isArchived: false,
    },
  });

  if (menuItems.length !== uniqueItemIds.length) {
    throw new Error("Salah satu menu pesanan tidak ditemukan atau sudah tidak aktif");
  }

  const menuItemMap = new Map(menuItems.map((m) => [m.id, m]));

  let subtotal = 0;
  const verifiedItems: {
    menuItemId: string;
    nameSnap: string;
    priceSnap: number;
    qty: number;
    note: string | null;
    stock: number | null;
  }[] = [];

  for (const input of normalizedItems) {
    const m = menuItemMap.get(input.menuItemId);
    if (!m) {
      throw new Error("Menu tidak ditemukan");
    }

    if (!m.isAvailable || (m.stock !== null && m.stock < input.qty)) {
      throw new Error(`Menu "${m.name}" sedang habis atau stok tidak mencukupi`);
    }

    subtotal += m.price * input.qty;
    verifiedItems.push({
      menuItemId: m.id,
      nameSnap: m.name,
      priceSnap: m.price,
      qty: input.qty,
      note: input.note,
      stock: m.stock,
    });
  }

  // 4. Payment Method & Anti-Abuse Pre-Checks
  const isCash = payload.paymentMethod === PaymentMethod.CASH;

  if (isCash) {
    if (!settings.cashEnabled) {
      throw new Error("Pembayaran tunai saat ini dinonaktifkan oleh toko");
    }

    if (subtotal > settings.cashMaxAmount) {
      throw new Error(
        `Total pesanan tunai melebihi batas maksimal Rp ${settings.cashMaxAmount.toLocaleString("id-ID")}. Silakan gunakan pembayaran QRIS.`
      );
    }

    const flag = await prisma.customerFlag.findUnique({
      where: { phone: normalizedPhone },
    });
    if (flag?.cashBlocked) {
      throw new Error("Untuk pesanan ini, mohon gunakan pembayaran QRIS.");
    }

    if (settings.requireOtpForCash) {
      const isVerified = await isPhoneOtpVerifiedRecently(normalizedPhone);
      if (!isVerified) {
        throw new Error(
          "Nomor WhatsApp Anda belum diverifikasi dengan kode OTP. Silakan lakukan verifikasi OTP terlebih dahulu sebelum melanjutkan pesanan tunai."
        );
      }
    }
  }

  // 5. Execute Atomic Transaction with Deadlock & Unique-Key Collision Retry
  const maxRetries = 3;
  let attempt = 0;

  while (attempt < maxRetries) {
    attempt++;
    try {
      const created = await prisma.$transaction(
        async (tx) => {
          // Verify active cash orders inside transaction to avoid parallel race condition
          if (isCash) {
            const activeCashCount = await tx.order.count({
              where: {
                customerPhone: normalizedPhone,
                paymentMethod: PaymentMethod.CASH,
                status: {
                  in: [OrderStatus.ORDERED, OrderStatus.PREPARING, OrderStatus.READY],
                },
              },
            });

            if (activeCashCount >= settings.cashMaxActivePerPhone) {
              throw new Error(
                "Nomor WhatsApp Anda masih memiliki pesanan tunai yang sedang diproses. Mohon selesaikan pengambilan pesanan sebelumnya terlebih dahulu."
              );
            }
          }

          // A. Slot Reservation (PostgreSQL atomic upsert-if-not-exists)
          await tx.$executeRaw`
            INSERT INTO "SlotUsage" ("slotStart", "activeCount", "cashCount")
            VALUES (${pickupSlot}, 0, 0)
            ON CONFLICT ("slotStart") DO NOTHING
          `;

          const slotReservation = await tx.slotUsage.updateMany({
            where: {
              slotStart: pickupSlot,
              activeCount: { lt: settings.slotCapacity },
              ...(isCash ? { cashCount: { lt: settings.cashQuotaPerSlot } } : {}),
            },
            data: {
              activeCount: { increment: 1 },
              ...(isCash ? { cashCount: { increment: 1 } } : {}),
            },
          });

          if (slotReservation.count === 0) {
            throw new Error("Slot waktu yang dipilih sudah penuh. Silakan pilih slot lain.");
          }

          // B. Stock Decrement
          for (const item of verifiedItems) {
            if (item.stock !== null) {
              const stockRes = await tx.menuItem.updateMany({
                where: {
                  id: item.menuItemId,
                  stock: { gte: item.qty },
                },
                data: {
                  stock: { decrement: item.qty },
                },
              });

              if (stockRes.count === 0) {
                throw new Error(
                  `Stok untuk menu "${item.nameSnap}" tidak mencukupi saat proses checkout.`
                );
              }
            }
          }

          // C. Daily Counter (PostgreSQL atomic increment & return)
          const todayDateWib = getTodayWibDateString();
          const seqRows = await tx.$queryRaw<{ lastSeq: number }[]>`
            INSERT INTO "DailyCounter" ("codeDate", "lastSeq")
            VALUES (${todayDateWib}, 1)
            ON CONFLICT ("codeDate")
            DO UPDATE SET "lastSeq" = "DailyCounter"."lastSeq" + 1
            RETURNING "lastSeq"
          `;
          const seq = Number(seqRows[0]?.lastSeq ?? 1);
          const code = `A-${String(seq).padStart(4, "0")}`;

          // D. QRIS Unique Amount or Cash
          let uniqueCode = 0;
          let totalAmount = subtotal;
          let pendingAmountKey: number | null = null;
          let initialStatus: OrderStatus = OrderStatus.ORDERED;
          let expiresAt: Date | null = null;

          if (!isCash) {
            initialStatus = OrderStatus.PENDING_PAYMENT;
            expiresAt = addMinutes(new Date(), settings.qrisPayWindowMinutes);

            let foundKey = false;
            for (let codeAttempt = 0; codeAttempt < 20; codeAttempt++) {
              uniqueCode = Math.floor(Math.random() * 99) + 1; // 1 - 99
              totalAmount = subtotal + uniqueCode;

              const existingWithKey = await tx.order.findUnique({
                where: { pendingAmountKey: totalAmount },
                select: { id: true },
              });

              if (!existingWithKey) {
                pendingAmountKey = totalAmount;
                foundKey = true;
                break;
              }
            }

            if (!foundKey) {
              throw new Error("Sistem pembayaran sedang sibuk, silakan coba beberapa detik lagi.");
            }
          }

          // E. Create Order & Token
          const token = nanoid(24);
          const order = await tx.order.create({
            data: {
              code,
              codeDate: todayDateWib,
              token,
              customerName,
              customerPhone: normalizedPhone,
              note: payload.note?.trim() || null,
              paymentMethod: payload.paymentMethod,
              status: initialStatus,
              subtotal,
              uniqueCode,
              totalAmount,
              pendingAmountKey,
              pickupSlot,
              expiresAt,
              items: {
                create: verifiedItems.map((vi) => ({
                  menuItemId: vi.menuItemId,
                  nameSnap: vi.nameSnap,
                  priceSnap: vi.priceSnap,
                  qty: vi.qty,
                  note: vi.note,
                })),
              },
              events: {
                create: {
                  fromStatus: null,
                  toStatus: initialStatus,
                  actor: "customer",
                  note: isCash
                    ? "Pesanan tunai dibuat via checkout web"
                    : `Pesanan QRIS dibuat dengan kode unik ${uniqueCode}`,
                },
              },
            },
          });

          return {
            orderId: order.id,
            token: order.token,
            code: order.code,
            status: order.status,
            paymentMethod: order.paymentMethod,
            totalAmount: order.totalAmount,
            uniqueCode,
            expiresAt: order.expiresAt ? order.expiresAt.toISOString() : null,
          };
        },
        {
          maxWait: 5000,
          timeout: 10000,
        }
      );

      // Await notification safely so Vercel Serverless doesn't terminate before dispatch finishes
      const appUrl = (process.env.APP_BASE_URL || "http://localhost:3000").replace(/\/$/, "");
      const trackingUrl = isCash
        ? `${appUrl}/pesanan/${created.token}`
        : `${appUrl}/bayar/${created.token}`;

      try {
        await sendNotification({
          orderId: created.orderId,
          toPhone: normalizedPhone,
          type: isCash ? "ORDER_CREATED_CASH" : "ORDER_CREATED_QRIS",
          paymentMethod: created.paymentMethod,
          customerName,
          orderCode: created.code,
          pickupSlot,
          totalAmount: created.totalAmount,
          uniqueCode: isCash ? undefined : created.uniqueCode,
          trackingUrl,
        });
      } catch (notifErr) {
        console.error("Notification dispatch error:", notifErr);
      }

      return {
        orderId: created.orderId,
        token: created.token,
        code: created.code,
        status: created.status,
        paymentMethod: created.paymentMethod,
        totalAmount: created.totalAmount,
        expiresAt: created.expiresAt,
      };
    } catch (err: unknown) {
      const e = err as { code?: string; message?: string; meta?: { code?: string; target?: unknown } };
      const msg = String(e?.message || "").toLowerCase();
      const pgCode = e?.meta?.code;
      const targetStr = JSON.stringify(e?.meta?.target ?? "");

      const isPendingKeyCollision =
        e?.code === "P2002" && targetStr.includes("pendingAmountKey");

      const isRetryableConcurrency =
        isPendingKeyCollision ||
        e?.code === "P2034" ||
        pgCode === "40P01" ||
        pgCode === "40001" ||
        msg.includes("deadlock") ||
        msg.includes("serialization") ||
        msg.includes("lock wait timeout");

      if (isRetryableConcurrency && attempt < maxRetries) {
        await new Promise((res) => setTimeout(res, 50 + Math.random() * 100));
        continue;
      }

      throw err;
    }
  }

  throw new Error("Gagal memproses pesanan karena batas waktu konkurensi terlampaui.");
}
