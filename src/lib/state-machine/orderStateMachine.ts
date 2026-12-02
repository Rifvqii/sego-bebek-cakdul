import { OrderStatus, PaymentMethod, Prisma, PrismaClient } from "@prisma/client";

export type StatusActor = "customer" | "system" | string; // string can be admin ID

export class InvalidStatusTransitionError extends Error {
  constructor(from: OrderStatus, to: OrderStatus) {
    super(`Perpindahan status tidak sah dari ${from} ke ${to}`);
    this.name = "InvalidStatusTransitionError";
  }
}

export class StatusConflictError extends Error {
  constructor() {
    super("Status pesanan telah berubah oleh proses lain atau tidak sesuai");
    this.name = "StatusConflictError";
  }
}

// Matriks transisi resmi yang diizinkan sesuai spesifikasi 7.1
const VALID_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  [OrderStatus.PENDING_PAYMENT]: [
    OrderStatus.PENDING_VALIDATION,
    OrderStatus.PAID,
    OrderStatus.EXPIRED,
  ],
  [OrderStatus.PENDING_VALIDATION]: [
    OrderStatus.PAID,
    OrderStatus.PAYMENT_NOT_RECEIVED,
    OrderStatus.EXPIRED,
  ],
  [OrderStatus.PAYMENT_NOT_RECEIVED]: [
    OrderStatus.PENDING_VALIDATION,
    OrderStatus.PAID,
    OrderStatus.EXPIRED,
  ],
  [OrderStatus.PAID]: [OrderStatus.PREPARING],
  [OrderStatus.ORDERED]: [OrderStatus.PREPARING],
  [OrderStatus.PREPARING]: [OrderStatus.READY],
  [OrderStatus.READY]: [OrderStatus.COMPLETED, OrderStatus.NO_SHOW],
  [OrderStatus.COMPLETED]: [],
  [OrderStatus.EXPIRED]: [],
  [OrderStatus.NO_SHOW]: [],
};

export function isValidTransition(from: OrderStatus, to: OrderStatus): boolean {
  const allowed = VALID_TRANSITIONS[from];
  return allowed ? allowed.includes(to) : false;
}

export interface TransitionOptions {
  orderId: string;
  expectedCurrentStatus: OrderStatus;
  nextStatus: OrderStatus;
  actor: StatusActor;
  note?: string;
  extraData?: Prisma.OrderUpdateManyMutationInput;
}

/**
 * Single source of truth for all order status transitions.
 * Guarantees atomic conditional updates, event recording, and side effects.
 */
export async function transitionOrder(
  tx: Omit<PrismaClient, "$connect" | "$disconnect" | "$on" | "$transaction" | "$use" | "$extends">,
  options: TransitionOptions
) {
  const { orderId, expectedCurrentStatus, nextStatus, actor, note, extraData = {} } = options;

  if (!isValidTransition(expectedCurrentStatus, nextStatus)) {
    throw new InvalidStatusTransitionError(expectedCurrentStatus, nextStatus);
  }

  // Fetch order to verify paymentMethod and associations for side effects
  const order = await tx.order.findUnique({
    where: { id: orderId },
    include: { items: true },
  });

  if (!order) {
    throw new Error("Pesanan tidak ditemukan");
  }

  if (order.status !== expectedCurrentStatus) {
    throw new StatusConflictError();
  }

  // Prepare extra data updates based on target status
  const updates: Prisma.OrderUpdateManyMutationInput = {
    status: nextStatus,
    ...extraData,
  };

  if (nextStatus === OrderStatus.PAID) {
    updates.validatedAt = extraData.validatedAt || new Date();
    updates.validatedById = extraData.validatedById || actor;
    updates.pendingAmountKey = null;
  } else if (nextStatus === OrderStatus.READY) {
    updates.readyAt = extraData.readyAt || new Date();
  } else if (nextStatus === OrderStatus.COMPLETED) {
    updates.completedAt = extraData.completedAt || new Date();
    if (order.paymentMethod === PaymentMethod.CASH && !order.cashReceivedAt) {
      updates.cashReceivedAt = extraData.cashReceivedAt || new Date();
    }
  } else if (nextStatus === OrderStatus.EXPIRED || nextStatus === OrderStatus.NO_SHOW) {
    updates.pendingAmountKey = null;
  }

  // 1. Perform atomic conditional update
  const result = await tx.order.updateMany({
    where: {
      id: orderId,
      status: expectedCurrentStatus,
    },
    data: updates,
  });

  if (result.count === 0) {
    throw new StatusConflictError();
  }

  // 2. Record audit trail event
  await tx.orderEvent.create({
    data: {
      orderId,
      fromStatus: expectedCurrentStatus,
      toStatus: nextStatus,
      actor,
      note: note || null,
    },
  });

  // 3. Side Effects: Slot release (guard both activeCount and cashCount against going negative)
  if (
    nextStatus === OrderStatus.COMPLETED ||
    nextStatus === OrderStatus.EXPIRED ||
    nextStatus === OrderStatus.NO_SHOW
  ) {
    await tx.slotUsage.updateMany({
      where: {
        slotStart: order.pickupSlot,
        activeCount: { gt: 0 },
      },
      data: {
        activeCount: { decrement: 1 },
      },
    });

    if (order.paymentMethod === PaymentMethod.CASH) {
      await tx.slotUsage.updateMany({
        where: {
          slotStart: order.pickupSlot,
          cashCount: { gt: 0 },
        },
        data: {
          cashCount: { decrement: 1 },
        },
      });
    }
  }

  // If moving to EXPIRED -> restore stock
  if (nextStatus === OrderStatus.EXPIRED) {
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
  }

  // If moving to NO_SHOW on CASH -> increment noShowCount & check blocking
  if (nextStatus === OrderStatus.NO_SHOW && order.paymentMethod === PaymentMethod.CASH) {
    const settings = await tx.storeSettings.findUnique({ where: { id: 1 } });
    const blockThreshold = settings?.cashBlockAfterNoShows ?? 2;

    const flag = await tx.customerFlag.upsert({
      where: { phone: order.customerPhone },
      update: {
        noShowCount: { increment: 1 },
      },
      create: {
        phone: order.customerPhone,
        noShowCount: 1,
        cashBlocked: false,
      },
    });

    if (flag.noShowCount >= blockThreshold) {
      await tx.customerFlag.update({
        where: { phone: order.customerPhone },
        data: { cashBlocked: true },
      });
    }
  }

  return { success: true, nextStatus };
}
