import type { InvoiceStatus, PaymentStatus } from "@/lib/fiber/types";
import type { AssetSymbol } from "@/lib/types";

export type HandoffStatus = "OPEN" | "RESERVED" | "SOLD" | "CANCELLED";

export type OrderStatus =
  | "AWAITING_PAYMENT"
  | "HELD"
  | "RELEASED"
  | "CANCELLED"
  | "EXPIRED";

export type Seller = {
  id: string;
  name: string;
  payoutInvoice?: string;
  createdAt: string;
};

export type Handoff = {
  id: string;
  sellerId: string;
  title: string;
  description: string;
  price: string;
  asset: AssetSymbol;
  /** Uploaded listing photos, served from /api/uploads/<name>. */
  images?: string[];
  meetupStart: string;
  meetupEnd: string;
  location: string;
  status: HandoffStatus;
  createdAt: string;
};

export type Order = {
  id: string;
  handoffId: string;
  buyerLabel: string;
  status: OrderStatus;
  amount: string;
  fee: string;
  feeBps: number;
  asset: AssetSymbol;
  invoiceAddress: string;
  paymentHash: string;
  preimage: string;
  paymentStatus?: PaymentStatus;
  invoiceStatus?: InvoiceStatus;
  createdAt: string;
  heldAt?: string;
  releasedAt?: string;
  cancelledAt?: string;
  expiresAt: string;
  payoutInvoice?: string;
  payoutPaymentHash?: string;
  lastError?: string;
};

export type Event = {
  id: string;
  handoffId?: string;
  orderId?: string;
  type: string;
  message: string;
  data?: Record<string, unknown>;
  createdAt: string;
};

export type Db = {
  version: 1;
  sellers: Seller[];
  handoffs: Handoff[];
  orders: Order[];
  events: Event[];
};
