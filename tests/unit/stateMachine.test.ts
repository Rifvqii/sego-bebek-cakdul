import { describe, it, expect } from "vitest";
import { isValidTransition } from "@/lib/state-machine/orderStateMachine";
import { OrderStatus } from "@prisma/client";

describe("Order State Machine Validations", () => {
  it("allows valid transitions for QRIS workflow", () => {
    expect(
      isValidTransition(OrderStatus.PENDING_PAYMENT, OrderStatus.PENDING_VALIDATION)
    ).toBe(true);
    expect(
      isValidTransition(OrderStatus.PENDING_VALIDATION, OrderStatus.PAID)
    ).toBe(true);
    expect(
      isValidTransition(OrderStatus.PENDING_VALIDATION, OrderStatus.PAYMENT_NOT_RECEIVED)
    ).toBe(true);
    expect(
      isValidTransition(OrderStatus.PAYMENT_NOT_RECEIVED, OrderStatus.PENDING_VALIDATION)
    ).toBe(true);
    expect(
      isValidTransition(OrderStatus.PAID, OrderStatus.PREPARING)
    ).toBe(true);
  });

  it("allows valid transitions for Cash workflow", () => {
    expect(
      isValidTransition(OrderStatus.ORDERED, OrderStatus.PREPARING)
    ).toBe(true);
  });

  it("allows valid common completion & no-show transitions", () => {
    expect(
      isValidTransition(OrderStatus.PREPARING, OrderStatus.READY)
    ).toBe(true);
    expect(
      isValidTransition(OrderStatus.READY, OrderStatus.COMPLETED)
    ).toBe(true);
    expect(
      isValidTransition(OrderStatus.READY, OrderStatus.NO_SHOW)
    ).toBe(true);
  });

  it("allows expiration from pending payment states", () => {
    expect(
      isValidTransition(OrderStatus.PENDING_PAYMENT, OrderStatus.EXPIRED)
    ).toBe(true);
    expect(
      isValidTransition(OrderStatus.PENDING_VALIDATION, OrderStatus.EXPIRED)
    ).toBe(true);
  });

  it("strictly rejects invalid illegal transitions", () => {
    // Cannot jump straight to completed from pending or ordered
    expect(
      isValidTransition(OrderStatus.PENDING_PAYMENT, OrderStatus.COMPLETED)
    ).toBe(false);
    expect(
      isValidTransition(OrderStatus.ORDERED, OrderStatus.COMPLETED)
    ).toBe(false);

    // Cannot jump back once completed, expired or no-show
    expect(
      isValidTransition(OrderStatus.COMPLETED, OrderStatus.ORDERED)
    ).toBe(false);
    expect(
      isValidTransition(OrderStatus.EXPIRED, OrderStatus.PAID)
    ).toBe(false);
    expect(
      isValidTransition(OrderStatus.NO_SHOW, OrderStatus.READY)
    ).toBe(false);
  });
});
