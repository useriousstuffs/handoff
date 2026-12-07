import type { InvoiceStatus, PaymentStatus } from "@/lib/fiber/types";
import type { AssetSymbol } from "@/lib/types";

export type HandoffStatus = "OPEN" | "RESERVED" | "SOLD" | "CANCELLED";

/** What a listing can be used for. BOTH is the default for rows created before modes existed. */
export type ListingMode = "SALE" | "RENT" | "BOTH";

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
  /** Sale price. Absent on a rent-only listing. */
  price?: string;
  /** Per-unit rental price. Absent on a sale-only listing. */
  rentPrice?: string;
  /** Which flows this listing supports. Legacy rows read as BOTH. */
  mode?: ListingMode;
  asset: AssetSymbol;
  /** Uploaded listing photos, served from /api/uploads/<name>. */
  images?: string[];
  /** Seller's Fiber invoice that release pays out to, set via POST /api/handoffs/:id/payout. */
  payoutInvoice?: string;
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
  /** Buyer's own CKB address from a connected wallet; identity only, not the payer. */
  buyerAddress?: string;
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

/**
 * A metered session: the buyer's node drips invoice-free (keysend) payments to the
 * merchant's node at a fixed amount per unit of use, up to a cap. Each tick is a
 * real Fiber payment, so the meter cannot be "topped up" without the buyer acting.
 */
export type Session = {
  id: string;
  handoffId: string;
  channelId: string;
  targetPubkey: string;
  status: "RUNNING" | "COMPLETED" | "FAILED";
  /** Amount moved per unit, in base units of the deployment asset (hex). */
  tickAmount: string;
  /** Cap on the number of ticks the buyer authorised. */
  maxTicks: number;
  ticks: Array<{ paymentHash: string; amount: string; status: PaymentStatus; at: string }>;
  spent: string;
  createdAt: string;
  stoppedAt?: string;
  lastError?: string;
};

export type Db = {
  version: 1;
  sellers: Seller[];
  handoffs: Handoff[];
  orders: Order[];
  sessions: Session[];
  events: Event[];
};
