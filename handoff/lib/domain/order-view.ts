import type { Order } from "@/lib/db/types";

/**
 * An order as exposed over HTTP. The hold-invoice preimage is the release secret:
 * anyone holding it can settle the invoice, so it must never leave the server.
 * Settlement reads it from the stored record, not from an API response.
 */
export type PublicOrder = Omit<Order, "preimage">;

export function toPublicOrder(order: Order): PublicOrder {
  const clone: Partial<Order> = { ...order };
  delete clone.preimage;
  return clone as PublicOrder;
}
