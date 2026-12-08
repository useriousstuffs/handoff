// A restarted FNN node does not remember its direct peer, and a payment over a channel
// whose peer session is gone fails with `max outbound liquidity 0` -> INSUFFICIENT_LIQUIDITY.
// Every real-mode script therefore reconnects the two local nodes first. The call is
// idempotent: FNN answers with an error if the peer is already there, which we ignore.

export const ESCROW_P2P = process.env.ESCROW_P2P ?? "/ip4/127.0.0.1/tcp/8228";
export const PAYER_P2P = process.env.PAYER_P2P ?? "/ip4/127.0.0.1/tcp/8238";

async function rpc(url, method, params) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: Date.now(), method, params }),
  });
  const payload = await response.json();
  if (payload.error) throw new Error(`${method}: ${payload.error.message}`);
  return payload.result;
}

/**
 * Connect escrow <-> payer in both directions. Returns what happened per side, so a
 * script can log it instead of silently depending on a previous run.
 */
export async function ensurePeers({ escrowRpc, payerRpc }) {
  const [escrowInfo, payerInfo] = await Promise.all([
    rpc(escrowRpc, "node_info", []),
    rpc(payerRpc, "node_info", []),
  ]);

  const connect = async (url, pubkey, address) => {
    try {
      await rpc(url, "connect_peer", [{ pubkey, address, save: true }]);
      return "connected";
    } catch (error) {
      // Already connected is the normal case on a second run.
      if (/already|connected|exists|duplicate/i.test(error.message)) return "already-connected";
      return `failed: ${error.message}`;
    }
  };

  const [toPayer, toEscrow] = await Promise.all([
    connect(escrowRpc, payerInfo.pubkey, PAYER_P2P),
    connect(payerRpc, escrowInfo.pubkey, ESCROW_P2P),
  ]);
  return { escrowToPayer: toPayer, payerToEscrow: toEscrow };
}
