import { describe, expect, it } from "vitest";
import type { Order } from "@/lib/db/types";
import { toPublicOrder } from "@/lib/domain/order-view";

function makeOrder(): Order {
  return {
    id: "ord_test",
    handoffId: "ho_test",
    buyerLabel: "Buyer",
    status: "AWAITING_PAYMENT",
    amount: "5",
    fee: "0.05",
    feeBps: 100,
    asset: "RUSD",
    invoiceAddress: "fibt1test",
    paymentHash: `0x${"1".repeat(64)}`,
    preimage: `0x${"2".repeat(64)}`,
    createdAt: "2026-12-04T00:00:00.000Z",
    expiresAt: "2026-12-04T00:15:00.000Z",
  };
}

describe("toPublicOrder", () => {
  it("removes the hold-invoice preimage", () => {
    const order = makeOrder();
    const publicOrder = toPublicOrder(order);
    expect("preimage" in publicOrder).toBe(false);
    expect(JSON.stringify(publicOrder)).not.toContain(order.preimage);
  });

  it("keeps the fields the UI needs", () => {
    const order = makeOrder();
    const publicOrder = toPublicOrder(order);
    expect(publicOrder.id).toBe(order.id);
    expect(publicOrder.status).toBe(order.status);
    expect(publicOrder.paymentHash).toBe(order.paymentHash);
    expect(publicOrder.invoiceAddress).toBe(order.invoiceAddress);
  });

  it("does not mutate the stored order", () => {
    const order = makeOrder();
    toPublicOrder(order);
    expect(order.preimage).toBe(`0x${"2".repeat(64)}`);
  });
});
