import { describe, expect, it } from "vitest";
import { demoItemFor } from "@/lib/domain/demo-listings";

/**
 * The showcase catalogue is re-seeded with suffixed ids (`-2`, `-3`) after a
 * shared demo consumes a generation, so window refreshes must resolve both.
 */
describe("demoItemFor", () => {
  it("maps a first-generation id to its showcase item", () => {
    expect(demoItemFor("ho_demo_leica")?.title).toContain("Leica");
  });

  it("ignores a restock suffix", () => {
    expect(demoItemFor("ho_demo_leica-3")?.id).toBe("ho_demo_leica");
    expect(demoItemFor("ho_demo_rtx4090-12")?.id).toBe("ho_demo_rtx4090");
  });

  it("returns null for a listing a user created", () => {
    expect(demoItemFor("ho_44cdc2cc0ea94d47a6e8b86a")).toBeNull();
  });

  it("does not match a look-alike id", () => {
    expect(demoItemFor("ho_demo_leica_extra")).toBeNull();
    expect(demoItemFor("ho_demo_")).toBeNull();
  });
});
