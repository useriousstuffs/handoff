import { describe, expect, it } from "vitest";
import { createHandoffSchema, updateHandoffSchema } from "@/lib/http/validation";

const base = {
  title: "Coldcard Q",
  description: "Sealed hardware signer with tamper-evident bag.",
  mode: "SALE" as const,
  salePrice: "5",
  meetupStart: "2026-12-06T10:00:00.000Z",
  meetupEnd: "2026-12-06T12:00:00.000Z",
  location: "Blue Bottle Coffee, Mint Plaza",
};

const photo = (name: string) => `/api/uploads/${name}.png`;

describe("createHandoffSchema — listing photos", () => {
  it("rejects a listing with no photos", () => {
    const result = createHandoffSchema.safeParse({ ...base, images: [] });
    expect(result.success).toBe(false);
  });

  it("rejects a listing with a single photo", () => {
    const result = createHandoffSchema.safeParse({ ...base, images: [photo("a")] });
    expect(result.success).toBe(false);
  });

  it("accepts two to six uploaded photos", () => {
    const result = createHandoffSchema.safeParse({
      ...base,
      images: [photo("a"), photo("b")],
    });
    expect(result.success).toBe(true);

    const six = createHandoffSchema.safeParse({
      ...base,
      images: ["a", "b", "c", "d", "e", "f"].map(photo),
    });
    expect(six.success).toBe(true);
  });

  it("rejects more than six photos", () => {
    const result = createHandoffSchema.safeParse({
      ...base,
      images: ["a", "b", "c", "d", "e", "f", "g"].map(photo),
    });
    expect(result.success).toBe(false);
  });

  it("accepts bundled demo photos and rejects anything else", () => {
    expect(
      createHandoffSchema.safeParse({
        ...base,
        images: ["/src/assets/images/gpu_founders_studio_1796314011144.jpg", photo("b")],
      }).success,
    ).toBe(true);

    for (const bad of [
      "https://example.com/photo.png",
      "/api/uploads/../secret.png",
      "/api/uploads/photo.gif",
      "/src/assets/images/../secret.jpg",
      "/src/assets/images/photo.gif",
    ]) {
      const result = createHandoffSchema.safeParse({ ...base, images: [bad, photo("b")] });
      expect(result.success).toBe(false);
    }
  });
});

describe("createHandoffSchema — listing mode prices", () => {
  const photos = [photo("a"), photo("b")];

  it("SALE needs a sale price and ignores the rental price", () => {
    expect(
      createHandoffSchema.safeParse({ ...base, images: photos, salePrice: undefined }).success,
    ).toBe(false);
    expect(
      createHandoffSchema.safeParse({
        ...base,
        mode: "SALE",
        salePrice: "5",
        rentPrice: "1",
        images: photos,
      }).success,
    ).toBe(true);
  });

  it("RENT needs a per-unit price and no sale price", () => {
    expect(
      createHandoffSchema.safeParse({
        ...base,
        mode: "RENT",
        salePrice: undefined,
        images: photos,
      }).success,
    ).toBe(false);
    expect(
      createHandoffSchema.safeParse({
        ...base,
        mode: "RENT",
        salePrice: undefined,
        rentPrice: "0.5",
        images: photos,
      }).success,
    ).toBe(true);
  });

  it("BOTH needs both prices", () => {
    expect(
      createHandoffSchema.safeParse({ ...base, mode: "BOTH", images: photos }).success,
    ).toBe(false);
    expect(
      createHandoffSchema.safeParse({
        ...base,
        mode: "BOTH",
        salePrice: "5",
        rentPrice: "0.5",
        images: photos,
      }).success,
    ).toBe(true);
  });
});

describe("updateHandoffSchema — editing terms", () => {
  it("accepts a mode with the prices that mode needs", () => {
    expect(updateHandoffSchema.safeParse({ mode: "SALE", salePrice: "6" }).success).toBe(true);
    expect(updateHandoffSchema.safeParse({ mode: "RENT", rentPrice: "0.4" }).success).toBe(true);
    expect(
      updateHandoffSchema.safeParse({ mode: "BOTH", salePrice: "6", rentPrice: "0.4" }).success,
    ).toBe(true);
  });

  it("rejects a mode that is missing its price", () => {
    expect(updateHandoffSchema.safeParse({ mode: "SALE" }).success).toBe(false);
    expect(updateHandoffSchema.safeParse({ mode: "RENT", salePrice: "6" }).success).toBe(false);
    expect(updateHandoffSchema.safeParse({ mode: "BOTH", rentPrice: "0.4" }).success).toBe(false);
  });

  it("rejects a non-positive or malformed price", () => {
    expect(updateHandoffSchema.safeParse({ mode: "SALE", salePrice: "0" }).success).toBe(false);
    expect(updateHandoffSchema.safeParse({ mode: "SALE", salePrice: "abc" }).success).toBe(false);
    expect(updateHandoffSchema.safeParse({ mode: "RENT", rentPrice: "-1" }).success).toBe(false);
  });
});
