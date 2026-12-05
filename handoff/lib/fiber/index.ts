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
  symbol: AssetSymbol;
  decimals: number;
  udtTypeScript: CkbScript | null;
};

export function getAssetConfig(): AssetConfig {
  const env = getEnv();
  return {
    symbol: env.demoAsset,
    // 1 CKB = 100,000,000 shannons (verified on-chain: a 500 CKB channel funds
    // 0xba43b7400 = 50,000,000,000). RUSD uses 8 decimals too: the Stable++
    // faucet cell holds 55,206,000,000,000 base units = 552,060.00000000 RUSD.
    decimals: 8,
    udtTypeScript: env.demoAsset === "RUSD" ? env.rusdTypeScript : null,
  };
}

export { FiberRpcClient, FiberRpcError } from "./rpc";
export * from "./amounts";
export * from "./chain";
export * from "./types";
