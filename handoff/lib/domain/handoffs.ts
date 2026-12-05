import { createHandoff as createHandoffRecord, getHandoffView, listHandoffs } from "@/lib/db/repo";
import type { Handoff } from "@/lib/db/types";
import { getEnv } from "@/lib/env";
import { parseUnits } from "@/lib/fiber/amounts";

export type CreateHandoffInput = {
  title: string;
  description: string;
  price: string;
  meetupStart: string;
  meetupEnd: string;
  location: string;
  images?: string[];
  sellerName?: string | undefined;
};

export async function createHandoff(input: CreateHandoffInput): Promise<Handoff> {
  const amount = parseUnits(input.price);
  if (amount <= 0n) {
    throw new Error("Price must be greater than zero");
  }

  return createHandoffRecord({
    ...(input.sellerName ? { sellerName: input.sellerName } : {}),
    title: input.title,
    description: input.description,
    price: input.price,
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

export { getHandoffView, listHandoffs };
