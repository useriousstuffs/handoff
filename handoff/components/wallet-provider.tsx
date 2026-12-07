"use client";

import { ccc, Provider } from "@ckb-ccc/connector-react";
import type { ReactNode } from "react";

// The deployment settles `Fibt` on CKB testnet, so the connector is pinned to the
// testnet client; a mainnet client would only mislabel the network in its UI.
const client = new ccc.ClientPublicTestnet();

/**
 * Wallet identity for buyers (plan W0).
 *
 * This is sign-in only: it proves who the buyer is and records their address on
 * the order. Payments still come from the configured Fiber payer, so connecting a
 * wallet here cannot move funds.
 */
export function WalletProvider({ children }: { children: ReactNode }) {
  return <Provider defaultClient={client}>{children}</Provider>;
}
