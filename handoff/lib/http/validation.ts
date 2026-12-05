import { z } from "zod";
import { parseUnits } from "@/lib/fiber/amounts";
import {
  MAX_HANDOFF_IMAGES,
  MIN_HANDOFF_IMAGES,
  UPLOAD_URL_PREFIX,
} from "@/lib/domain/uploads";
import { AppError } from "./errors";

const priceSchema = z
  .string()
  .trim()
  .regex(/^\d+(\.\d{1,8})?$/, "Enter a valid amount")
  .refine((value) => {
    try {
      return parseUnits(value) > 0n;
    } catch {
      return false;
    }
  }, "Amount must be greater than zero");

const listingPhotoSchema = z
  .string()
  .refine(
    (value) =>
      value.startsWith(UPLOAD_URL_PREFIX) &&
      /^[a-z0-9-]+\.(jpg|png|webp)$/.test(value.slice(UPLOAD_URL_PREFIX.length)),
    "Photo must be an uploaded image",
  );

export const createHandoffSchema = z
  .object({
    title: z.string().trim().min(3).max(120),
    description: z.string().trim().min(3).max(600),
    mode: z.enum(["SALE", "RENT", "BOTH"]),
    salePrice: priceSchema.optional(),
    rentPrice: priceSchema.optional(),
    meetupStart: z.string().datetime(),
    meetupEnd: z.string().datetime(),
    location: z.string().trim().min(3).max(140),
    images: z
      .array(listingPhotoSchema)
      .min(MIN_HANDOFF_IMAGES, `Add at least ${MIN_HANDOFF_IMAGES} photos`)
      .max(MAX_HANDOFF_IMAGES, `Add at most ${MAX_HANDOFF_IMAGES} photos`),
    sellerName: z.string().trim().min(1).max(60).optional(),
  })
  .superRefine((value, ctx) => {
    if (Date.parse(value.meetupEnd) <= Date.parse(value.meetupStart)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["meetupEnd"],
        message: "Meetup end must be after the start",
      });
    }

    // A listing must carry a price for every flow it enables, and only those.
    if ((value.mode === "SALE" || value.mode === "BOTH") && !value.salePrice) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["salePrice"],
        message: "Set the sale price for a listing you can sell",
      });
    }
    if ((value.mode === "RENT" || value.mode === "BOTH") && !value.rentPrice) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["rentPrice"],
        message: "Set the rental price per unit for a listing you can rent",
      });
    }
  });

export const createOrderSchema = z.object({
  buyerLabel: z.string().trim().min(1).max(60).default("Demo buyer"),
});

export const startSessionSchema = z.object({
  handoffId: z.string().trim().min(1),
  maxUnits: z.number().int().min(1).max(240),
});

export const setPayoutInvoiceSchema = z.object({
  payoutInvoice: z.string().trim().min(20).max(2000),
});

export async function parseJsonBody<T>(request: Request, schema: z.ZodType<T>): Promise<T> {
  const text = await request.text();
  let json: unknown;

  try {
    json = text.trim() ? JSON.parse(text) : {};
  } catch {
    throw new AppError("VALIDATION_ERROR", "Request body must be valid JSON", 400);
  }

  return schema.parse(json);
}
