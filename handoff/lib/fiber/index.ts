import { getEnv } from "@/lib/env";
import type { AssetSymbol, Currency } from "@/lib/types";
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
    // Every asset on this network uses 8 decimals: 1 CKB = 100,000,000 shannons,
    // and the cWBTC faucet reports `decimals: 8` for its token as well.
    decimals: 8,
    udtTypeScript: env.demoAsset === "UDT" ? env.udtTypeScript : null,
  };
}

export { FiberRpcClient, FiberRpcError } from "./rpc";
export * from "./amounts";
export * from "./chain";
export * from "./types";
