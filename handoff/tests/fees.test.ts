import { describe, expect, it } from "vitest";
import { calculateFeeBreakdown } from "@/design/domain/escrow";
import { sellerFee } from "@/lib/domain/fees";
import { parseUnits } from "@/lib/fiber/amounts";

describe("sellerFee", () => {
  it("charges 1% for a normal price", () => {
    expect(sellerFee(500_000_000n, 100)).toBe(5_000_000n); // 5 RUSD -> 0.05
    expect(sellerFee(125_000_000_000n, 100)).toBe(1_250_000_000n); // 1250 -> 12.5
  });

  it("rounds half-up at the base-unit boundary", () => {
    expect(sellerFee(50n, 100)).toBe(1n); // 0.5 unit rounds up
    expect(sellerFee(49n, 100)).toBe(0n); // 0.49 rounds down
  });

  it("returns zero for zero or non-positive fees", () => {
    expect(sellerFee(0n, 100)).toBe(0n);
    expect(sellerFee(500_000_000n, 0)).toBe(0n);
  });

  it("matches the UI breakdown for sample prices", () => {
    for (const price of ["5", "0.05", "1250", "3400", "0.00000005", "12.34567891", "999.99999999"]) {
      expect(sellerFee(parseUnits(price), 100)).toBe(calculateFeeBreakdown(price).feeUnits);
    }
  });
});
