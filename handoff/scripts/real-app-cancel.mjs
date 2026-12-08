import { ensurePeers } from "./lib/real-peers.mjs";
/**
 * Real-rail cancel path, driven through the product API:
 * create → order → pay (real hold) → sync to HELD → cancel → refund.
 *
 *   npm run e2e:real:cancel
 */
const APP = process.env.APP_URL ?? "http://127.0.0.1:3000";
const ESCROW = process.env.ESCROW_RPC ?? "http://127.0.0.1:8227";
const PAYER = process.env.PAYER_RPC ?? "http://127.0.0.1:8237";
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function http(path, init) {
  const response = await fetch(`${APP}${path}`, {
    ...init,
    headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
    cache: "no-store",
  });
  const payload = await response.json();
  if (!payload.ok) {
    throw new Error(`${path}: ${payload.error?.code ?? "ERROR"} ${payload.error?.message ?? ""}`);
  }
  return payload.data;
}

async function fiber(url, method, params = []) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: Date.now(), method, params }),
  });
  const payload = await response.json();
  if (payload.error) throw new Error(`${method}: ${payload.error.message}`);
  return payload.result;
}

async function payerLocal() {
  const result = await fiber(PAYER, "list_channels", [{}]);
  const ckb = result.channels.filter((c) => !c.funding_udt_type_script);
  return ckb.map((c) => ({ id: c.channel_id, local: c.local_balance, remote: c.remote_balance }));
}

async function waitForOrder(orderId, status, attempts = 40) {
  for (let i = 0; i < attempts; i++) {
    const order = await http(`/api/orders/${orderId}/sync`, { method: "POST" });
    console.log(
      `sync ${i}: order=${order.status} invoice=${order.invoiceStatus ?? "None"} payment=${order.paymentStatus ?? "None"}`,
    );
    if (order.status === status) return order;
    if (["RELEASED", "CANCELLED", "EXPIRED"].includes(order.status)) {
      throw new Error(`Unexpected terminal state ${order.status}`);
    }
    await sleep(1500);
  }
  throw new Error(`Order ${orderId} never reached ${status}`);
}

const status = await http("/api/fiber/status");
if (status.demoMode) throw new Error("App is running mock; start it with npm run serve:real");
console.log("peers:", JSON.stringify(await ensurePeers({ escrowRpc: ESCROW, payerRpc: PAYER })));
if (status.asset !== "CKB") throw new Error(`Expected DEMO_ASSET=CKB, got ${status.asset}`);
if (!status.demoPayer) throw new Error("DEMO_PAYER must be true");

const before = await payerLocal();
console.log("payer channels before:", JSON.stringify(before));

const stamp = new Date().toISOString().slice(11, 19);
const start = new Date(Date.now() + 60 * 60 * 1000);
const end = new Date(start.getTime() + 60 * 60 * 1000);

const PHOTO_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

async function uploadPhotos(count = 2) {
  const form = new FormData();
  for (let i = 0; i < count; i++) {
    form.append("files", new File([PHOTO_PNG], `photo-${i + 1}.png`, { type: "image/png" }));
  }
  const response = await fetch(`${APP}/api/uploads`, { method: "POST", body: form });
  const payload = await response.json();
  if (!payload.ok) throw new Error(`/api/uploads: ${payload.error?.message ?? "upload failed"}`);
  return payload.data.images;
}

const images = await uploadPhotos();

const handoff = await http("/api/handoffs", {
  method: "POST",
  body: JSON.stringify({
    title: `Real cancel path ${stamp}`,
    description: "Created by scripts/real-app-cancel.mjs to prove the refund path on Fiber testnet.",
    mode: "SALE",
    salePrice: "0.5",
    meetupStart: start.toISOString(),
    meetupEnd: end.toISOString(),
    location: "Berlin · Hermannplatz",
    images,
    sellerName: "Cancel-path seller",
  }),
});
console.log("handoff:", handoff.id, handoff.price, handoff.asset);

const created = await http(`/api/handoffs/${handoff.id}/orders`, {
  method: "POST",
  body: JSON.stringify({ buyerLabel: "Cancel-path buyer" }),
});
console.log("order:", created.id, created.status);

await http(`/api/orders/${created.id}/pay`, { method: "POST" });
const held = await waitForOrder(created.id, "HELD");
const nodeHeld = await fiber(ESCROW, "get_invoice", [{ payment_hash: held.paymentHash }]);
const payHeld = await fiber(PAYER, "get_payment", [{ payment_hash: held.paymentHash }]);
console.log(`held: invoice=${nodeHeld.status} payment=${payHeld.status}`);

const afterHold = await payerLocal();
console.log("payer channels while held:", JSON.stringify(afterHold));

const cancelled = await http(`/api/orders/${created.id}/cancel`, { method: "POST" });
const nodeCancelled = await fiber(ESCROW, "get_invoice", [{ payment_hash: cancelled.paymentHash }]);
// The payer session resolves to Failed asynchronously; give it a moment before asserting.
let payCancelled = await fiber(PAYER, "get_payment", [{ payment_hash: cancelled.paymentHash }]);
for (let attempt = 0; attempt < 20 && payCancelled.status === "Inflight"; attempt++) {
  await sleep(500);
  payCancelled = await fiber(PAYER, "get_payment", [{ payment_hash: cancelled.paymentHash }]);
}
const afterCancel = await payerLocal();
console.log("payer channels after cancel:", JSON.stringify(afterCancel));

const reopened = await http(`/api/handoffs/${handoff.id}`);
const summary = {
  handoffId: handoff.id,
  orderId: cancelled.id,
  paymentHash: cancelled.paymentHash,
  orderStatus: cancelled.status,
  invoiceAfterCancel: nodeCancelled.status,
  paymentAfterCancel: payCancelled.status,
  handoffStatus: reopened.handoff.status,
  amount: `${cancelled.amount} ${cancelled.asset}`,
};
console.log(JSON.stringify(summary, null, 2));

if (cancelled.status !== "CANCELLED") throw new Error(`Expected CANCELLED, got ${cancelled.status}`);
if (nodeCancelled.status !== "Cancelled") throw new Error(`Expected invoice Cancelled, got ${nodeCancelled.status}`);
if (payCancelled.status !== "Failed") throw new Error(`Expected payment Failed, got ${payCancelled.status}`);
if (reopened.handoff.status !== "OPEN") throw new Error(`Expected handoff OPEN, got ${reopened.handoff.status}`);
console.log("REAL CANCEL E2E PASSED");
