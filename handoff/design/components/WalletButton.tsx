"use client";

import { useEffect } from "react";
import { useCcc, useSigner } from "@ckb-ccc/connector-react";
import { Wallet, X } from "lucide-react";
import { useHandoffStore } from "../state/HandoffStore";

function shortAddress(address: string): string {
  return address.length > 16 ? `${address.slice(0, 8)}…${address.slice(-6)}` : address;
}

/**
 * Connect/disconnect a CKB wallet (JoyID, OKX, …) through the official CCC
 * connector. The address is identity only — see `WalletProvider`.
 */
export function WalletButton() {
  const { open, disconnect } = useCcc();
  const signer = useSigner();
  const { walletAddress, setWalletAddress } = useHandoffStore();

  useEffect(() => {
    let cancelled = false;
    if (!signer) {
      setWalletAddress(null);
      return;
    }
    signer
      .getAddresses()
      .then((addresses) => {
        if (!cancelled) setWalletAddress(addresses[0] ?? null);
      })
      .catch(() => {
        if (!cancelled) setWalletAddress(null);
      });
    return () => {
      cancelled = true;
    };
  }, [signer, setWalletAddress]);

  if (walletAddress) {
    return (
      <div className="flex items-center gap-1 rounded-full bg-[#181818] pl-3 pr-1 py-1">
        <Wallet className="w-3.5 h-3.5 text-[#B9F5D0]" aria-hidden="true" />
        <span className="font-mono text-[11px] font-bold text-[#F5F5F5]">
          {shortAddress(walletAddress)}
        </span>
        <button
          type="button"
          onClick={() => void disconnect()}
          aria-label="Disconnect wallet"
          title="Disconnect wallet"
          className="rounded-full p-1 text-[#D4D4D4] hover:bg-[#333] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1842B6]"
        >
          <X className="w-3 h-3" aria-hidden="true" />
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => open()}
      className="inline-flex items-center gap-1.5 rounded-full border border-[#181818] px-3 py-1.5 font-condensed text-[11px] font-extrabold uppercase tracking-wider text-[#181818] hover:bg-[#181818] hover:text-[#F5F5F5] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1842B6]"
    >
      <Wallet className="w-3.5 h-3.5" aria-hidden="true" />
      Connect wallet
    </button>
  );
}
