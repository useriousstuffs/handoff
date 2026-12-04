import { describe, expect, it } from "vitest";
import type { Order } from "@/lib/db/types";
import { transition } from "@/lib/domain/state-machine";

function makeOrder(overrides: Partial<Order> = {}): Order {
  return {
    id: "ord_test",
    handoffId: "ho_test",
    buyerLabel: "Buyer",
    status: "AWAITING_PAYMENT",
    amount: "5",
    fee: "0.05",
    feeBps: 100,
    asset: "RUSD",
    invoiceAddress: "fibtmock1test",
    paymentHash: `0x${"1".repeat(64)}`,
    preimage: `0x${"2".repeat(64)}`,
    createdAt: "2026-12-03T00:00:00.000Z",
    expiresAt: "2026-12-03T00:15:00.000Z",
    ...overrides,
  };
}

describe("PAYMENT_DETECTED", () => {
  it("moves to HELD when the invoice is Received and the payment is Inflight", () => {
    const next = transition(makeOrder(), {
      type: "PAYMENT_DETECTED",
      paymentStatus: "Inflight",
      invoiceStatus: "Received",
    });
    expect(next.status).toBe("HELD");
    expect(next.heldAt).toBeDefined();
  });

  it("accepts Success + Received as held", () => {
    const next = transition(makeOrder(), {
      type: "PAYMENT_DETECTED",
      paymentStatus: "Success",
      invoiceStatus: "Received",
    });
    expect(next.status).toBe("HELD");
  });

  it("treats a Received invoice as held even when the sender status is unknown", () => {
    // Real FNN returns a receiver-side payment record that can still read
    // `Created` on the merchant node; the locked invoice is the source of truth.
    const next = transition(makeOrder(), {
      type: "PAYMENT_DETECTED",
      paymentStatus: "Created",
      invoiceStatus: "Received",
    });
    expect(next.status).toBe("HELD");
    expect(next.heldAt).toBeDefined();
  });

  it("treats an already-Paid invoice as held (settlement retry)", () => {
    const next = transition(makeOrder(), {
      type: "PAYMENT_DETECTED",
      paymentStatus: "Success",
      invoiceStatus: "Paid",
    });
    expect(next.status).toBe("HELD");
  });

  it("stays AWAITING_PAYMENT while the invoice is Open", () => {
    const next = transition(makeOrder(), {
      type: "PAYMENT_DETECTED",
      paymentStatus: "Created",
      invoiceStatus: "Open",
    });
    expect(next.status).toBe("AWAITING_PAYMENT");
    expect(next.invoiceStatus).toBe("Open");
  });

  it("expires when the invoice expired before payment", () => {
    const next = transition(makeOrder(), {
      type: "PAYMENT_DETECTED",
      paymentStatus: "Created",
      invoiceStatus: "Expired",
    });
    expect(next.status).toBe("EXPIRED");
    expect(next.lastError).toMatch(/payment window/i);
  });
});

describe("RELEASE", () => {
  it("releases a held order", () => {
    const held = makeOrder({ status: "HELD" });
    const next = transition(held, { type: "RELEASE" });
    expect(next.status).toBe("RELEASED");
    expect(next.releasedAt).toBeDefined();
  });

  it("is idempotent once released", () => {
    const released = makeOrder({ status: "RELEASED" });
    expect(transition(released, { type: "RELEASE" }).status).toBe("RELEASED");
  });

  it("refuses to release an unpaid order", () => {
    expect(() => transition(makeOrder(), { type: "RELEASE" })).toThrow(/held order/i);
  });
});

describe("CANCEL and EXPIRE", () => {
  it("cancels a held order", () => {
    const next = transition(makeOrder({ status: "HELD" }), { type: "CANCEL" });
    expect(next.status).toBe("CANCELLED");
    expect(next.cancelledAt).toBeDefined();
  });

  it("is idempotent once cancelled", () => {
    const cancelled = makeOrder({ status: "CANCELLED" });
    expect(transition(cancelled, { type: "CANCEL" }).status).toBe("CANCELLED");
  });

  it("refuses to cancel a released order", () => {
    expect(() => transition(makeOrder({ status: "RELEASED" }), { type: "CANCEL" })).toThrow(
      /cancelled/i,
    );
  });

  it("expires an unpaid order", () => {
    const next = transition(makeOrder(), { type: "EXPIRE", reason: "closed" });
    expect(next.status).toBe("EXPIRED");
    expect(next.lastError).toBe("closed");
  });
});
