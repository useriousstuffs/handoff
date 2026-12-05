import { describe, expect, it } from "vitest";
import { createHandoffSchema } from "@/lib/http/validation";

const base = {
  title: "Coldcard Q",
  description: "Sealed hardware signer with tamper-evident bag.",
  price: "5",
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
