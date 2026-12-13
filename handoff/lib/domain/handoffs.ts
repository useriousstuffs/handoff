import {
  createHandoff as createHandoffRecord,
  getHandoffView as getHandoffViewRecord,
  listHandoffs,
  updateHandoffListing as updateHandoffListingRecord,
} from "@/lib/db/repo";
import type { Handoff, ListingMode } from "@/lib/db/types";
import { getEnv } from "@/lib/env";
import { parseUnits } from "@/lib/fiber/amounts";
import { AppError } from "@/lib/http/errors";
import { isPast } from "@/lib/utils/time";
import { logger } from "@/lib/utils/logger";
import { expireOrder } from "./orders";

export type CreateHandoffInput = {
  /** Stable id, used by the seeded demo listings. */
  id?: string;
  title: string;
  description: string;
  mode: ListingMode;
  /** Required when the listing can be sold. */
  salePrice?: string | undefined;
  /** Per-unit price, required when the listing can be rented. */
  rentPrice?: string | undefined;
  meetupStart: string;
  meetupEnd: string;
  location: string;
  images?: string[];
  sellerName?: string | undefined;
};

function assertPrice(label: string, value: string | undefined): string {
  if (!value) {
    throw new AppError("VALIDATION_ERROR", `${label} is required for this listing mode`, 400);
  }
  const amount = parseUnits(value);
  if (amount <= 0n) {
    throw new AppError("VALIDATION_ERROR", `${label} must be greater than zero`, 400);
  }
  return value;
}

export async function createHandoff(input: CreateHandoffInput): Promise<Handoff> {
  const sellable = input.mode === "SALE" || input.mode === "BOTH";
  const rentable = input.mode === "RENT" || input.mode === "BOTH";

  // A listing must know what each enabled flow costs; the other price is dropped.
  const price = sellable ? assertPrice("Sale price", input.salePrice) : undefined;
  const rentPrice = rentable ? assertPrice("Rental price per unit", input.rentPrice) : undefined;

  return createHandoffRecord({
    ...(input.id ? { id: input.id } : {}),
    ...(input.sellerName ? { sellerName: input.sellerName } : {}),
    title: input.title,
    description: input.description,
    mode: input.mode,
    ...(price ? { price } : {}),
    ...(rentPrice ? { rentPrice } : {}),
    // Option A: one asset per deployment. Fiber payments are single-asset end to
    // end, so the listing is stamped with the configured asset instead of trusting
    // a client-supplied ticker. `createOrder` re-checks this before invoicing.
    asset: getEnv().demoAsset,
    ...(input.images && input.images.length > 0 ? { images: input.images } : {}),
    meetupStart: input.meetupStart,
    meetupEnd: input.meetupEnd,
    location: input.location,
  });
}

export { listHandoffs };

/**
 * Read one listing. An unpaid order whose payment window closed is closed here:
 * no background job runs on a serverless host, and a listing must not stay
 * reserved by an abandoned lock.
 */
export async function getHandoffView(
  handoffId: string,
): Promise<Awaited<ReturnType<typeof getHandoffViewRecord>>> {
  const view = await getHandoffViewRecord(handoffId);
  if (!view || !view.order) return view;

  const { order } = view;
  if (order.status !== "AWAITING_PAYMENT" || !isPast(order.expiresAt)) return view;

  try {
    await expireOrder(order.id, "The payment window closed before the funds were locked.");
  } catch (error) {
    // Still payable on the node, or the node is unreachable: show the live state
    // instead of failing the read.
    logger.warn("handoff.lazy_expire_failed", {
      orderId: order.id,
      message: error instanceof Error ? error.message : String(error),
    });
    return view;
  }

  return getHandoffViewRecord(handoffId);
}

export type UpdateHandoffInput = {
  mode: ListingMode;
  salePrice?: string | undefined;
  rentPrice?: string | undefined;
};

export async function updateHandoffListing(
  handoffId: string,
  input: UpdateHandoffInput,
): Promise<NonNullable<Awaited<ReturnType<typeof getHandoffView>>>> {
  const sellable = input.mode === "SALE" || input.mode === "BOTH";
  const rentable = input.mode === "RENT" || input.mode === "BOTH";
  const price = sellable ? assertPrice("Sale price", input.salePrice) : undefined;
  const rentPrice = rentable ? assertPrice("Rental price per unit", input.rentPrice) : undefined;

  await updateHandoffListingRecord(handoffId, {
    mode: input.mode,
    ...(price ? { price } : {}),
    ...(rentPrice ? { rentPrice } : {}),
  });

  const view = await getHandoffView(handoffId);
  if (!view) throw new AppError("NOT_FOUND", "Handoff not found", 404);
  return view;
}

