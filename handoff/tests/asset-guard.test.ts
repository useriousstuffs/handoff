import { describe, expect, it } from "vitest";
import { assertAssetMatchesConfig } from "@/lib/domain/orders";
import { AppError } from "@/lib/http/errors";

describe("asset guard (one asset per deployment)", () => {
  it("passes when the listing asset matches the configured asset", () => {
    expect(() => assertAssetMatchesConfig("CKB", "CKB")).not.toThrow();
    expect(() => assertAssetMatchesConfig("RUSD", "RUSD")).not.toThrow();
  });

  it("rejects a listing stamped with another asset with 409 CONFLICT", () => {
    for (const [handoffAsset, configAsset] of [
      ["RUSD", "CKB"],
      ["CKB", "RUSD"],
    ] as const) {
      let caught: unknown;
      try {
        assertAssetMatchesConfig(handoffAsset, configAsset);
      } catch (error) {
        caught = error;
      }

      expect(caught).toBeInstanceOf(AppError);
      const appError = caught as AppError;
      expect(appError.code).toBe("CONFLICT");
      expect(appError.httpStatus).toBe(409);
      expect(appError.message).toContain(handoffAsset);
      expect(appError.message).toContain(configAsset);
      expect(appError.details).toEqual({ handoffAsset, configAsset });
    }
  });
});
