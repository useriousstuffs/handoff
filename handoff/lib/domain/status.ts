import { fromHexQuantity, formatUnits } from "@/lib/fiber/amounts";
import { getAssetConfig, getEscrowClient } from "@/lib/fiber";
import type { CkbScript } from "@/lib/fiber/types";
import { getEnv } from "@/lib/env";

export type FiberStatus = {
  version: string;
  pubkey: string | null;
  demoMode: boolean;
  demoPayer: boolean;
  asset: "CKB" | "RUSD";
  channels: Array<{
    channelId: string | null;
    state: string;
    local: string;
    remote: string;
  }>;
  /** Channels that fund a different asset than the configured demo asset. */
  otherAssetChannels: number;
};

function sameScript(a: CkbScript | null, b: CkbScript): boolean {
  if (!a) return false;
  return (
    a.code_hash.toLowerCase() === b.code_hash.toLowerCase() &&
    a.hash_type === b.hash_type &&
    a.args.toLowerCase() === b.args.toLowerCase()
  );
}

export async function getFiberStatus(): Promise<FiberStatus> {
  const client = getEscrowClient();
  const [info, channels] = await Promise.all([client.nodeInfo(), client.listChannels()]);
  const { decimals, symbol, udtTypeScript } = getAssetConfig();
  const env = getEnv();

  // Balances are denominated in the channel's asset. Only format channels that
  // fund the configured asset; a CKB channel does not hold RUSD and vice versa.
  const matching = channels.channels.filter((channel) => {
    const funded = channel.funding_udt_type_script ?? null;
    return udtTypeScript ? sameScript(funded, udtTypeScript) : funded === null;
  });

  return {
    version: info.version,
    pubkey: info.pubkey ?? null,
    // The in-process rail is a simulation regardless of the DEMO_MODE label, so the
    // UI must never present it as a live node.
    demoMode: env.demoMode || env.fiberRpcUrl === "demo",
    demoPayer: env.demoPayer,
    asset: symbol,
    channels: matching.map((channel) => ({
      channelId: channel.channel_id ?? null,
      state: channel.state?.state_name ?? "Unknown",
      local: channel.local_balance
        ? formatUnits(fromHexQuantity(channel.local_balance), decimals, 2)
        : "0",
      remote: channel.remote_balance
        ? formatUnits(fromHexQuantity(channel.remote_balance), decimals, 2)
        : "0",
    })),
    otherAssetChannels: channels.channels.length - matching.length,
  };
}
