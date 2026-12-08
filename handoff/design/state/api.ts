import type {
  ErrorScenario,
  EscrowOrder,
  HandoffItem,
  HandoffStatus,
  OrderStatus,
  InvoiceStatus,
  PaymentStatus,
} from "../domain/escrow";
import { calculateFeeBreakdown, formatUnitsToRusd, parseRusdToUnits } from "../domain/escrow";

type ApiEnvelope<T> =
  | { ok: true; data: T }
  | { ok: false; error: { code: string; message: string } };

type ApiHandoff = {
  id: string;
  sellerId: string;
  title: string;
  description: string;
  /** Sale price; absent on a rent-only listing. */
  price?: string;
  rentPrice?: string;
  mode?: "SALE" | "RENT" | "BOTH";
  asset: "CKB" | "UDT";
  images?: string[];
  payoutInvoice?: string;
  meetupStart: string;
  meetupEnd: string;
  location: string;
  status: HandoffStatus;
  createdAt: string;
};

type ApiOrder = {
  id: string;
  handoffId: string;
  buyerAddress?: string;
  status: OrderStatus;
  amount: string;
  fee: string;
  feeBps: number;
  asset: "CKB" | "UDT";
  invoiceAddress: string;
  paymentHash: string;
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

const DESIGN_META: Record<string, { imageUrl?: string; sellerAlias: string }> = {
  "Coldcard Q Hardware Signer (Sealed)": {
    imageUrl: "/src/assets/images/hardware_wallet_studio_1796314011478.jpg",
    sellerAlias: "0x71c…9a4e",
  },
  "NVIDIA RTX 4090 Founders Edition 24GB": {
    imageUrl: "/src/assets/images/gpu_founders_studio_1796314011144.jpg",
    sellerAlias: "0x94a…3d12",
  },
  "Leica M10-R Digital Rangefinder + 35mm Summicron": {
    imageUrl: "/src/assets/images/rangefinder_camera_studio_1796314011823.jpg",
    sellerAlias: "0x3b8…e04f",
  },
  "iPhone 16 Pro 256GB Natural Titanium (Unlocked)": {
    imageUrl: "/src/assets/images/titanium_smartphone_studio_1796314012084.jpg",
    sellerAlias: "0x52f…81c0",
  },
};

export class DesignApiError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "DesignApiError";
  }
}

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      cache: "no-store",
      ...init,
      headers: {
        "content-type": "application/json",
        ...(init?.headers ?? {}),
      },
    });
  } catch {
    throw new DesignApiError("NETWORK", "Could not reach Handoff. Check your connection.");
  }

  let payload: ApiEnvelope<T>;
  try {
    payload = (await response.json()) as ApiEnvelope<T>;
  } catch {
    throw new DesignApiError("BAD_RESPONSE", "Handoff returned an unreadable response.");
  }

  if (!payload.ok) {
    throw new DesignApiError(payload.error.code, payload.error.message);
  }
  return payload.data;
}

function mapOrder(order: ApiOrder | null): EscrowOrder | null {
  if (!order) return null;
  // The server already decided the fee it will charge. Recompute nothing here: derive
  // only the display strings from the stored amount and fee so a deployment with a
  // non-default FEE_BPS shows the fee it actually charges.
  const amountUnits = parseRusdToUnits(order.amount) ?? 0n;
  const feeUnits = parseRusdToUnits(order.fee) ?? 0n;
  const errorScenario: ErrorScenario = order.lastError ? "PAYOUT_PENDING" : "NONE";

  return {
    id: order.id,
    handoffId: order.handoffId,
    ...(order.buyerAddress ? { buyerAddress: order.buyerAddress } : {}),
    status: order.status,
    invoiceStatus: (order.invoiceStatus ?? "None") as InvoiceStatus,
    paymentStatus: (order.paymentStatus ?? "None") as PaymentStatus,
    invoice: order.invoiceAddress,
    paymentHash: order.paymentHash,
    amountRusd: formatUnitsToRusd(amountUnits),
    sellerFeeRusd: formatUnitsToRusd(feeUnits),
    netToSellerRusd: formatUnitsToRusd(amountUnits > feeUnits ? amountUnits - feeUnits : 0n),
    createdAt: order.createdAt,
    expiresAt: order.expiresAt,
    heldAt: order.heldAt ?? null,
    settledAt: order.releasedAt ?? null,
    cancelledAt: order.cancelledAt ?? null,
    ...(order.payoutInvoice ? { payoutInvoice: order.payoutInvoice } : {}),
    ...(order.payoutPaymentHash ? { payoutPaymentHash: order.payoutPaymentHash } : {}),
    ...(order.lastError ? { errorMessage: order.lastError } : {}),
    errorScenario,
  };
}

function mapHandoff(handoff: ApiHandoff, order: ApiOrder | null): HandoffItem {
  const meta = DESIGN_META[handoff.title];
  const images = handoff.images?.length
    ? handoff.images
    : meta?.imageUrl
      ? [meta.imageUrl]
      : [];
  // Rent-only listings have no sale price; show the per-unit price in its place.
  const displayPrice = handoff.price ?? handoff.rentPrice ?? "0";
  return {
    id: handoff.id,
    title: handoff.title,
    description: handoff.description,
    priceRusd: calculateFeeBreakdown(displayPrice).amountFormatted,
    ...(handoff.rentPrice
      ? { rentPriceRusd: calculateFeeBreakdown(handoff.rentPrice).amountFormatted }
      : {}),
    ...(handoff.mode ? { mode: handoff.mode } : {}),
    meetupPlace: handoff.location,
    meetupStartsAt: handoff.meetupStart,
    meetupEndsAt: handoff.meetupEnd,
    status: handoff.status,
    sellerAlias: meta?.sellerAlias ?? `0x${handoff.sellerId.slice(-4)}`,
    ...(images.length > 0 ? { imageUrl: images[0], images } : {}),
    ...(handoff.payoutInvoice ? { payoutInvoice: handoff.payoutInvoice } : {}),
    createdAt: handoff.createdAt,
    order: mapOrder(order),
  };
}

export async function loadHandoffsApi(): Promise<HandoffItem[]> {
  const list = await api<{ handoffs: ApiHandoff[] }>("/api/handoffs");
  return Promise.all(
    list.handoffs.map(async (handoff) => {
      try {
        const view = await api<{ handoff: ApiHandoff; order: ApiOrder | null }>(
          `/api/handoffs/${encodeURIComponent(handoff.id)}`,
        );
        return mapHandoff(view.handoff, view.order);
      } catch {
        return mapHandoff(handoff, null);
      }
    }),
  );
}

export async function setPayoutInvoiceApi(handoffId: string, payoutInvoice: string): Promise<void> {
  await api(`/api/handoffs/${encodeURIComponent(handoffId)}/payout`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ payoutInvoice }),
  });
}
export async function uploadListingPhotos(files: File[]): Promise<string[]> {
  if (files.length === 0) return [];
  const form = new FormData();
  for (const file of files) form.append("files", file);

  let response: Response;
  try {
    response = await fetch("/api/uploads", { method: "POST", body: form });
  } catch {
    throw new DesignApiError("NETWORK", "Could not upload the photos. Check your connection.");
  }

  let payload: ApiEnvelope<{ images: string[] }>;
  try {
    payload = (await response.json()) as ApiEnvelope<{ images: string[] }>;
  } catch {
    throw new DesignApiError("BAD_RESPONSE", "The upload service returned an unreadable response.");
  }
  if (!payload.ok) {
    throw new DesignApiError(payload.error.code, payload.error.message);
  }
  return payload.data.images;
}

export async function createHandoffApi(input: {
  title: string;
  description: string;
  mode: "SALE" | "RENT" | "BOTH";
  priceRusd: string;
  rentPriceRusd?: string;
  meetupPlace: string;
  meetupStartsAt: string;
  meetupEndsAt: string;
  images: string[];
}): Promise<HandoffItem> {
  const sells = input.mode === "SALE" || input.mode === "BOTH";
  const rents = input.mode === "RENT" || input.mode === "BOTH";
  const handoff = await api<ApiHandoff>("/api/handoffs", {
    method: "POST",
    body: JSON.stringify({
      title: input.title,
      description: input.description,
      mode: input.mode,
      ...(sells ? { salePrice: input.priceRusd } : {}),
      ...(rents && input.rentPriceRusd ? { rentPrice: input.rentPriceRusd } : {}),
      meetupStart: new Date(input.meetupStartsAt).toISOString(),
      meetupEnd: new Date(input.meetupEndsAt).toISOString(),
      location: input.meetupPlace,
      images: input.images,
      sellerName: "Demo seller",
    }),
  });
  return mapHandoff(handoff, null);
}

export async function updateHandoffApi(
  handoffId: string,
  input: { mode: "SALE" | "RENT" | "BOTH"; salePrice?: string; rentPrice?: string },
): Promise<HandoffItem> {
  const sells = input.mode === "SALE" || input.mode === "BOTH";
  const rents = input.mode === "RENT" || input.mode === "BOTH";
  const view = await api<{ handoff: ApiHandoff; order: ApiOrder | null }>(
    `/api/handoffs/${encodeURIComponent(handoffId)}`,
    {
      method: "PATCH",
      body: JSON.stringify({
        mode: input.mode,
        ...(sells && input.salePrice ? { salePrice: input.salePrice } : {}),
        ...(rents && input.rentPrice ? { rentPrice: input.rentPrice } : {}),
      }),
    },
  );
  return mapHandoff(view.handoff, view.order);
}

export async function createOrderApi(
  handoffId: string,
  buyerAddress?: string | null,
): Promise<EscrowOrder> {
  const order = await api<ApiOrder>(`/api/handoffs/${encodeURIComponent(handoffId)}/orders`, {
    method: "POST",
    body: JSON.stringify({
      buyerLabel: "Demo buyer",
      ...(buyerAddress ? { buyerAddress } : {}),
    }),
  });
  return mapRequired(order);
}

export async function payOrderApi(orderId: string): Promise<EscrowOrder> {
  return mapRequired(
    await api<ApiOrder>(`/api/orders/${encodeURIComponent(orderId)}/pay`, { method: "POST" }),
  );
}

export async function releaseOrderApi(orderId: string): Promise<EscrowOrder> {
  return mapRequired(
    await api<ApiOrder>(`/api/orders/${encodeURIComponent(orderId)}/release`, { method: "POST" }),
  );
}

export async function cancelOrderApi(orderId: string): Promise<EscrowOrder> {
  return mapRequired(
    await api<ApiOrder>(`/api/orders/${encodeURIComponent(orderId)}/cancel`, { method: "POST" }),
  );
}

export async function syncOrderApi(orderId: string): Promise<EscrowOrder> {
  return mapRequired(
    await api<ApiOrder>(`/api/orders/${encodeURIComponent(orderId)}/sync`, { method: "POST" }),
  );
}

function mapRequired(order: ApiOrder): EscrowOrder {
  const mapped = mapOrder(order);
  if (!mapped) throw new DesignApiError("BAD_RESPONSE", "Order was not returned.");
  return mapped;
}

export function errorScenarioFor(error: unknown): ErrorScenario {
  const code = error instanceof DesignApiError ? error.code : "NETWORK";
  // Only actual rail failures may claim the rail is down. A browser that cannot reach the
  // app, or a listing that refuses the action, must not blame the Fiber node.
  if (code === "NETWORK" || code === "BAD_RESPONSE") return "SERVICE_OFFLINE";
  if (code === "CONFLICT" || code === "NOT_FOUND" || code === "VALIDATION_ERROR") {
    return "LISTING_UNAVAILABLE";
  }
  if (code === "INSUFFICIENT_LIQUIDITY") return "INSUFFICIENT_LIQUIDITY";
  if (code === "INVOICE_EXPIRED") return "EXPIRED_WHILE_POLLING";
  // A failed payment is not an expired hold: the invoice window may still be open and
  // no funds moved. It gets its own copy so the screen does not claim a timeout.
  if (code === "PAYMENT_FAILED") return "PAYMENT_FAILED";
  if (code === "FIBER_UNAVAILABLE" || code === "FIBER_RPC_ERROR") return "RAIL_OFFLINE";
  return "RAIL_OFFLINE";
}

export function designErrorMessage(error: unknown): string | undefined {
  if (error instanceof DesignApiError) return error.message;
  if (error instanceof Error) return error.message;
  return undefined;
}
