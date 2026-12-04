import type { Currency } from "./types";

/**
 * Chain → invoice currency.
 *
 * Verified against fiber v0.10.1:
 * - `crates/fiber-lib/src/ckb/contracts.rs:176-185` treats the mainnet and testnet
 *   genesis hashes specially and falls back to the dev chain for anything else.
 * - `crates/fiber-json-types/src/invoice.rs:12-20` defines Currency as
 *   Fibb (mainnet) / Fibt (testnet) / Fibd (devnet, also the serde default).
 *
 * Mirrors that rule instead of hardcoding "Fibt".
 */
export const MAINNET_GENESIS_HASH =
  "0x92b197aa1fba0f63633922c61c92375c9c074a93e85963554f5499fe1450d0e5";
export const TESTNET_GENESIS_HASH =
  "0x10639e0895502b5688a6be8cf69460d76541bfa4821629d86d62ba0aae3f9606";

export function currencyForChainHash(chainHash: string): Currency {
  switch (chainHash.toLowerCase()) {
    case MAINNET_GENESIS_HASH:
      return "Fibb";
    case TESTNET_GENESIS_HASH:
      return "Fibt";
    default:
      return "Fibd";
  }
}
