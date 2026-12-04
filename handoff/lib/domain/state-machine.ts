import type { Order } from "@/lib/db/types";
import type { InvoiceStatus, PaymentStatus } from "@/lib/fiber/types";
import { AppError } from "@/lib/http/errors";
import { nowIso } from "@/lib/utils/time";

export type OrderAction =
  | { type: "PAYMENT_DETECTED"; paymentStatus: PaymentStatus; invoiceStatus: InvoiceStatus }
  | { type: "RELEASE" }
  | { type: "CANCEL" }
  | { type: "EXPIRE"; reason?: string };

function conflict(message: string): never {
  throw new AppError("CONFLICT", message, 409);
}

export function transition(order: Order, action: OrderAction): Order {
  switch (action.type) {
    case "PAYMENT_DETECTED": {
      if (order.status === "HELD") return order;
      if (order.status !== "AWAITING_PAYMENT") {
        conflict(`Cannot update payment for an order in ${order.status}`);
      }

      // The merchant only ever sees its own invoice state. `Received` means the
      // funds are locked in the hold invoice, which is the authoritative signal.
      // `Paid` can only appear if settlement already happened (e.g. a retry), so
      // it is also a captured state. The sender-side payment status is
      // display-only and may be unknown on this node.
      if (action.invoiceStatus === "Received" || action.invoiceStatus === "Paid") {
        return {
          ...order,
          status: "HELD",
          paymentStatus: action.paymentStatus,
          invoiceStatus: action.invoiceStatus,
          heldAt: order.heldAt ?? nowIso(),
        };
      }

      if (action.invoiceStatus === "Expired" || action.invoiceStatus === "Cancelled") {
        return {
          ...order,
          status: "EXPIRED",
          paymentStatus: action.paymentStatus,
          invoiceStatus: action.invoiceStatus,
          lastError: "The payment window closed before the funds were locked.",
        };
      }

      return {
        ...order,
        paymentStatus: action.paymentStatus,
        invoiceStatus: action.invoiceStatus,
      };
    }

    case "RELEASE": {
      if (order.status === "RELEASED") return order;
      if (order.status !== "HELD") conflict("Only a held order can be released");
      return { ...order, status: "RELEASED", releasedAt: nowIso() };
    }

    case "CANCEL": {
      if (order.status === "CANCELLED") return order;
      if (order.status !== "AWAITING_PAYMENT" && order.status !== "HELD") {
        conflict("Only an active order can be cancelled");
      }
      return { ...order, status: "CANCELLED", cancelledAt: nowIso() };
    }

    case "EXPIRE": {
      if (order.status === "EXPIRED") return order;
      if (order.status !== "AWAITING_PAYMENT") conflict("Only an unpaid order can expire");
      return {
        ...order,
        status: "EXPIRED",
        lastError: action.reason ?? "The payment window closed.",
      };
    }
  }
}

export function canRelease(order: Order): boolean {
  return order.status === "HELD";
}

export function canCancel(order: Order): boolean {
  return order.status === "AWAITING_PAYMENT" || order.status === "HELD";
}
