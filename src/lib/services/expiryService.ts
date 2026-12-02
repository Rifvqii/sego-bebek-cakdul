import prisma from "@/lib/db";
import { OrderStatus } from "@prisma/client";
import { sendNotification } from "@/lib/services/notificationService";

/**
 * Process expired QRIS orders (Lazy Expiry & Cron)
 * Status: PENDING_PAYMENT, PENDING_VALIDATION, PAYMENT_NOT_RECEIVED with expiresAt < now
 */
export async function processExpiredOrders(): Promise<{ expiredCount: number }> {
  const now = new Date();

  const overdueOrders = await prisma.order.findMany({
    where: {
      status: {
        in: [
          OrderStatus.PENDING_PAYMENT,
          OrderStatus.PENDING_VALIDATION,
          OrderStatus.PAYMENT_NOT_RECEIVED,
        ],
      },
      expiresAt: {
        lt: now,
      },
    },
    include: {
      items: true,
    },
    take: 50,
  });

  if (overdueOrders.length === 0) {
    return { expiredCount: 0 };
  }

  let expiredCount = 0;

  for (const order of overdueOrders) {
    try {
      const transitioned = await prisma.$transaction(async (tx) => {
        // Atomic status transition
        const result = await tx.order.updateMany({
          where: {
            id: order.id,
            status: order.status,
          },
          data: {
            status: OrderStatus.EXPIRED,
            pendingAmountKey: null, // release unique amount key
          },
        });

        if (result.count === 0) return false; // already processed concurrently

        // Record audit event
        await tx.orderEvent.create({
          data: {
            orderId: order.id,
            fromStatus: order.status,
            toStatus: OrderStatus.EXPIRED,
            actor: "system",
            note: "Kedaluwarsa otomatis karena batas waktu pembayaran lewat",
          },
        });

        // 1. Release slot in SlotUsage
        await tx.slotUsage.updateMany({
          where: {
            slotStart: order.pickupSlot,
            activeCount: { gt: 0 },
          },
          data: {
            activeCount: { decrement: 1 },
          },
        });

        // 2. Restore menu items stock
        for (const item of order.items) {
          await tx.menuItem.updateMany({
            where: {
              id: item.menuItemId,
              stock: { not: null },
            },
            data: {
              stock: { increment: item.qty },
            },
          });
        }

        return true;
      });

      if (transitioned) {
        expiredCount++;
        // Dispatch notification OUTSIDE DB transaction and await safely for serverless reliability
        try {
          await sendNotification({
            orderId: order.id,
            toPhone: order.customerPhone,
            type: "ORDER_EXPIRED",
            customerName: order.customerName,
            orderCode: order.code,
          });
        } catch (notifErr) {
          console.error("Expiry notification error:", notifErr);
        }
      }
    } catch (e) {
      console.error(`Failed to expire order ${order.id}:`, e);
    }
  }

  return { expiredCount };
}
