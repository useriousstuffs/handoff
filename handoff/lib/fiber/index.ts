import { getEnv } from "@/lib/env";
import type { Currency } from "@/lib/types";
import { currencyForChainHash } from "./chain";
import { FiberRpcClient, FiberRpcError } from "./rpc";
import type { CkbScript } from "./types";

let escrowClient: FiberRpcClient | null = null;
let payerClient: FiberRpcClient | null = null;
let currencyPromise: Promise<Currency> | null = null;

export function getEscrowClient(): FiberRpcClient {
  const env = getEnv();
  escrowClient ??= new FiberRpcClient(env.fiberRpcUrl, env.fiberRpcToken, "escrow");
  return escrowClient;
}

export function getPayerClient(): FiberRpcClient {
  const env = getEnv();
  payerClient ??= new FiberRpcClient(env.payerRpcUrl, env.payerRpcToken, "payer");
  return payerClient;
}

/**
 * Invoice currency is a property of the connected chain, not a config choice:
 * read `node_info.chain_hash` once and map it (see `./chain`).
 */
export async function getInvoiceCurrency(): Promise<Currency> {
  currencyPromise ??= getEscrowClient()
    .nodeInfo()
    .then((info) => {
      if (!info.chain_hash) {
        throw new FiberRpcError("node_info", null, "node_info did not return chain_hash");
      }
      return currencyForChainHash(info.chain_hash);
    })
    .catch((error: unknown) => {
      currencyPromise = null;
      throw error;
    });
  return currencyPromise;
}

export type AssetConfig = {
  /** Rail the deployment settles: `CKB` or the configured `UDT`. */
  rail: "CKB" | "UDT";
  /** Ticker shown to users, e.g. `CKB` or `cWBTC`. */
  symbol: string;
  decimals: number;
  udtTypeScript: CkbScript | null;
};

export function getAssetConfig(): AssetConfig {
  const env = getEnv();
  return {
    rail: env.demoAsset,
    symbol: env.assetSymbol,
    // Every asset this build handles has 8 decimals: CKB (shannons, 1 CKB =
    // 100,000,000) and the cWBTC test token both use 8. Verified in docs/fiber-reference.md §2.
    decimals: 8,
    udtTypeScript: env.demoAsset === "UDT" ? env.udtTypeScript : null,
  };
}

export { FiberRpcClient, FiberRpcError } from "./rpc";
export * from "./amounts";
export * from "./chain";
export * from "./types";
