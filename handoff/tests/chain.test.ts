import { describe, expect, it } from "vitest";
import {
  MAINNET_GENESIS_HASH,
  TESTNET_GENESIS_HASH,
  currencyForChainHash,
} from "@/lib/fiber/chain";

describe("currencyForChainHash", () => {
  it("maps the mainnet genesis hash to Fibb", () => {
    expect(currencyForChainHash(MAINNET_GENESIS_HASH)).toBe("Fibb");
  });

  it("maps the testnet genesis hash to Fibt", () => {
    expect(currencyForChainHash(TESTNET_GENESIS_HASH)).toBe("Fibt");
  });

  it("is case insensitive", () => {
    expect(currencyForChainHash(TESTNET_GENESIS_HASH.toUpperCase().replace("0X", "0x"))).toBe(
      "Fibt",
    );
  });

  it("falls back to Fibd for any other chain, mirroring FNN's dev branch", () => {
    expect(currencyForChainHash(`0x${"0".repeat(64)}`)).toBe("Fibd");
  });
});
