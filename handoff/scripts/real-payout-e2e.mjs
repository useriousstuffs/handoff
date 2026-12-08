// Seller payout on real FNN testnet: the escrow node settles the buyer's hold and then
// pays the seller's own invoice in the same channel.
//
// Demo topology note: only two nodes run locally, so the payer node also acts as the
// seller's wallet. The economics still prove the mechanism — after both legs the escrow
// node keeps exactly the seller fee and the seller wallet is down exactly that fee.
import { ensurePeers } from "./lib/real-peers.mjs";
const BASE = process.env.BASE ?? "http://127.0.0.1:3000";
const ESCROW_RPC = process.env.ESCROW_RPC ?? "http://127.0.0.1:8227";
const PAYER_RPC = process.env.PAYER_RPC ?? "http://127.0.0.1:8237";
const PRICE = 0.5; // CKB
const FEE_BPS = 100;

const hex = (n) => `0x${BigInt(n).toString(16)}`;
const ckb = (n) => BigInt(Math.round(n * 1e8));

const rpc = async (url, method, params = []) => {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: Date.now(), method, params }),
  });
  const payload = await response.json();
  if (payload.error) throw new Error(`${method}: ${payload.error.message}`);
  return payload.result;
};

const appFetch = async (path, options = {}) => {
  const response = await fetch(`${BASE}${path}`, options);
  const payload = await response.json();
  return { status: response.status, payload };
};

const localOf = async (url, channelId) => {
  const list = await rpc(url, "list_channels", [{}]);
  const channel =
    (channelId ? list.channels.find((entry) => entry.channel_id === channelId) : null) ??
    list.channels.find((entry) => entry.state?.state_name === "ChannelReady");
  if (!channel) throw new Error(`no ready channel on ${url}`);
  return { channelId: channel.channel_id, local: BigInt(channel.local_balance ?? "0x0") };
};

const uploadTwoPhotos = async () => {
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    "base64",
  );
  const form = new FormData();
  for (const name of ["a.png", "b.png"]) {
    form.append("files", new File([png], name, { type: "image/png" }));
  }
  const uploaded = await appFetch("/api/uploads", { method: "POST", body: form });
  return uploaded.payload.data.images;
};

console.log("peers:", JSON.stringify(await ensurePeers({ escrowRpc: ESCROW_RPC, payerRpc: PAYER_RPC })));

const createListing = async (images) => {
  const listing = await appFetch("/api/handoffs", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      title: "Payout E2E listing",
      description: "Exercises the seller payout path end to end.",
      mode: "SALE",
      salePrice: String(PRICE),
      meetupStart: new Date(Date.now() + 86_400_000).toISOString(),
      meetupEnd: new Date(Date.now() + 90_000_000).toISOString(),
      location: "Sightglass Coffee, SoMa",
      images,
    }),
  });
  if (listing.status !== 200) throw new Error(`listing: ${JSON.stringify(listing.payload)}`);
  return listing.payload.data.id;
};

(async () => {
  const gross = ckb(PRICE);
  const fee = (gross * BigInt(FEE_BPS)) / 10_000n;
  const net = gross - fee;

  const escrowBefore = await localOf(ESCROW_RPC, null);
  const payerBefore = await localOf(PAYER_RPC, escrowBefore.channelId);

  // 1. The seller wallet creates the payout invoice for the exact net amount.
  const invoice = await rpc(PAYER_RPC, "new_invoice", [
    { amount: hex(net), currency: "Fibt", description: "Handoff seller payout" },
  ]);
  console.log("payout invoice:", invoice.invoice_address.slice(0, 28) + "…");

  // 2. A listing with the two photos the API requires.
  const handoffId = await createListing(await uploadTwoPhotos());

  // 3. A wrong amount must be rejected before any money can move.
  const wrong = await rpc(PAYER_RPC, "new_invoice", [
    { amount: hex(gross), currency: "Fibt", description: "wrong amount" },
  ]);
  const rejected = await appFetch(`/api/handoffs/${handoffId}/payout`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ payoutInvoice: wrong.invoice_address }),
  });
  console.log("wrong-amount payout:", rejected.status, rejected.payload?.error?.message ?? "-");

  // 4. The correct invoice is accepted and stored on the listing.
  const saved = await appFetch(`/api/handoffs/${handoffId}/payout`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ payoutInvoice: invoice.invoice_address }),
  });
  if (saved.status !== 200) throw new Error(`payout save: ${JSON.stringify(saved.payload)}`);
  const stored = saved.payload.data.handoff.payoutInvoice === invoice.invoice_address;
  console.log("payout saved on listing:", stored);

  // 5. Buyer locks, then releases; release settles the hold and pays the seller.
  const order = await appFetch(`/api/handoffs/${handoffId}/orders`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ buyerLabel: "Payout buyer" }),
  });
  if (order.status !== 200) throw new Error(`order: ${JSON.stringify(order.payload)}`);
  const orderId = order.payload.data.id;

  await appFetch(`/api/orders/${orderId}/pay`, { method: "POST" });
  await appFetch(`/api/orders/${orderId}/sync`, { method: "POST" });
  const released = await appFetch(`/api/orders/${orderId}/release`, { method: "POST" });
  const releasedOrder = released.payload.data;
  console.log(
    "release:",
    released.status,
    releasedOrder.status,
    "payout hash:",
    releasedOrder.payoutPaymentHash?.slice(0, 12) ?? "none",
  );
  if (!releasedOrder.payoutPaymentHash) throw new Error("no payout payment hash on the order");

  let payout = await rpc(ESCROW_RPC, "get_payment", [
    { payment_hash: releasedOrder.payoutPaymentHash },
  ]);
  for (let attempt = 0; attempt < 15 && payout.status === "Inflight"; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    payout = await rpc(ESCROW_RPC, "get_payment", [
      { payment_hash: releasedOrder.payoutPaymentHash },
    ]);
  }
  console.log("escrow paid out:", payout.status);

  const escrowAfter = await localOf(ESCROW_RPC, escrowBefore.channelId);
  const payerAfter = await localOf(PAYER_RPC, escrowBefore.channelId);
  const escrowDelta = escrowAfter.local - escrowBefore.local;
  const payerDelta = payerAfter.local - payerBefore.local;
  console.log("escrow delta:", String(escrowDelta), "payer delta:", String(payerDelta), "fee:", String(fee));

  const pass =
    rejected.status === 400 &&
    stored &&
    released.status === 200 &&
    releasedOrder.status === "RELEASED" &&
    payout.status === "Success" &&
    escrowDelta === fee &&
    payerDelta === -fee;
  console.log(pass ? "PAYOUT=PASS" : "PAYOUT=FAIL");
  process.exit(pass ? 0 : 1);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});

