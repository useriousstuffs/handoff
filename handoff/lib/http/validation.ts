import { z } from "zod";
import { parseUnits } from "@/lib/fiber/amounts";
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

export const createHandoffSchema = z
  .object({
    title: z.string().trim().min(3).max(120),
    description: z.string().trim().min(3).max(600),
    price: priceSchema,
    meetupStart: z.string().datetime(),
    meetupEnd: z.string().datetime(),
    location: z.string().trim().min(3).max(140),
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
  });

export const createOrderSchema = z.object({
  buyerLabel: z.string().trim().min(1).max(60).default("Demo buyer"),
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
