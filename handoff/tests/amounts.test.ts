import { describe, expect, it } from "vitest";
import {
  formatUnits,
  fromHexQuantity,
  parseUnits,
  sha256Hex,
  shortHex,
  toHexQuantity,
} from "@/lib/fiber/amounts";

describe("parseUnits", () => {
  it("converts whole and fractional amounts to 8-decimal base units", () => {
    expect(parseUnits("5")).toBe(500_000_000n);
    expect(parseUnits("3.5")).toBe(350_000_000n);
    expect(parseUnits("0.00000001")).toBe(1n);
  });

  it("rejects negative, non-numeric and over-precise values", () => {
    expect(() => parseUnits("-1")).toThrow();
    expect(() => parseUnits("abc")).toThrow();
    expect(() => parseUnits("1.123456789")).toThrow();
  });
});

describe("formatUnits", () => {
  it("formats base units without floating point drift", () => {
    expect(formatUnits(500_000_000n)).toBe("5");
    expect(formatUnits(350_000_000n)).toBe("3.5");
    expect(formatUnits(1n)).toBe("0");
    expect(formatUnits(100_000_001n, 8, 8)).toBe("1.00000001");
  });
});

describe("hex quantities", () => {
  it("round-trips 5 RUSD", () => {
    expect(toHexQuantity(500_000_000n)).toBe("0x1dcd6500");
    expect(fromHexQuantity("0x1dcd6500")).toBe(500_000_000n);
  });

  it("rejects negative and malformed values", () => {
    expect(() => toHexQuantity(-1n)).toThrow();
    expect(() => fromHexQuantity("nope")).toThrow();
  });
});

describe("sha256Hex", () => {
  it("hashes a 32-byte preimage deterministically", () => {
    const preimage = `0x${"0".repeat(64)}`;
    const first = sha256Hex(preimage);
    const second = sha256Hex(preimage);
    expect(first).toBe(second);
    expect(first).toMatch(/^0x[0-9a-f]{64}$/);
    expect(first).not.toBe(preimage);
  });

  it("rejects non-32-byte inputs", () => {
    expect(() => sha256Hex("0x1234")).toThrow();
  });
});

describe("shortHex", () => {
  it("leaves short values intact and truncates long ones", () => {
    expect(shortHex("0x1234")).toBe("0x1234");
    expect(shortHex(`0x${"1".repeat(64)}`, 10, 8)).toContain("…");
  });
});
