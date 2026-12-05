import { describe, expect, it } from "vitest";
import { createHandoffSchema } from "@/lib/http/validation";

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

  it("rejects references that are not uploaded images", () => {
    for (const bad of [
      "/src/assets/images/photo.jpg",
      "https://example.com/photo.png",
      "/api/uploads/../secret.png",
      "/api/uploads/photo.gif",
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
