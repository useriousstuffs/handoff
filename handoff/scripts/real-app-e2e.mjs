/**
 * Product-level real testnet E2E.
 *
 * Drives the running app's public HTTP API against a real FNN escrow/payer pair,
 * then verifies the same payment hashes on the Fiber node itself.
 *
 *   npm run serve:real     # app on :3000 pointed at 8227/8237
 *   npm run e2e:real       # this script
 */
import { ensurePeers } from "./lib/real-peers.mjs";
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

async function waitForOrder(orderId, status, attempts = 40) {
  for (let i = 0; i < attempts; i++) {
    const order = await http(`/api/orders/${orderId}/sync`, { method: "POST" });
    console.log(
      `sync ${i}: order=${order.status} invoice=${order.invoiceStatus ?? "None"} payment=${order.paymentStatus ?? "None"}`,
    );
    if (order.status === status) return order;
    if (order.status === "EXPIRED" || order.status === "CANCELLED") {
      throw new Error(`Order left the happy path: ${order.status}`);
    }
    await sleep(1500);
  }
  throw new Error(`Order ${orderId} never reached ${status}`);
}

const status = await http("/api/fiber/status");
console.log("fiber status:", JSON.stringify(status));
console.log("peers:", JSON.stringify(await ensurePeers({ escrowRpc: ESCROW, payerRpc: PAYER })));
if (status.demoMode) {
  throw new Error("App is running with DEMO_MODE=true; start it with npm run serve:real");
}
if (status.asset !== "CKB") {
  throw new Error(`Expected DEMO_ASSET=CKB for the real CKB proof, got ${status.asset}`);
}
if (!status.demoPayer) {
  throw new Error("DEMO_PAYER must be true to drive the payer node from the app");
}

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
    title: `Real E2E relay tester ${stamp}`,
    description: "Created by scripts/real-app-e2e.mjs to prove the app settles on Fiber testnet.",
    mode: "SALE",
    salePrice: "0.5",
    meetupStart: start.toISOString(),
    meetupEnd: end.toISOString(),
    location: "Berlin · Hermannplatz",
    images,
    sellerName: "E2E seller",
  }),
});
console.log("handoff:", handoff.id, handoff.price, handoff.asset, handoff.status);

const created = await http(`/api/handoffs/${handoff.id}/orders`, {
  method: "POST",
  body: JSON.stringify({ buyerLabel: "E2E buyer" }),
});
console.log(
  `order: ${created.id} ${created.status} invoice=${created.invoiceAddress.slice(0, 24)}…`,
);

const invoiceBeforePay = await fiber(ESCROW, "get_invoice", [{ payment_hash: created.paymentHash }]);
console.log("node invoice before pay:", invoiceBeforePay.status);

await http(`/api/orders/${created.id}/pay`, { method: "POST" });
const held = await waitForOrder(created.id, "HELD");
console.log("HELD on real node:", held.id);

const nodeHeld = await fiber(ESCROW, "get_invoice", [{ payment_hash: held.paymentHash }]);
const payHeld = await fiber(PAYER, "get_payment", [{ payment_hash: held.paymentHash }]);
console.log(`node after hold: invoice=${nodeHeld.status} payment=${payHeld.status}`);

const released = await http(`/api/orders/${created.id}/release`, { method: "POST" });
const nodePaid = await fiber(ESCROW, "get_invoice", [{ payment_hash: released.paymentHash }]);
const payPaid = await fiber(PAYER, "get_payment", [{ payment_hash: released.paymentHash }]);

const summary = {
  app: APP,
  escrowRpc: ESCROW,
  fiberVersion: status.version,
  handoffId: handoff.id,
  orderId: released.id,
  paymentHash: released.paymentHash,
  orderStatus: released.status,
  heldInvoice: nodeHeld.status,
  heldPayment: payHeld.status,
  releasedInvoice: nodePaid.status,
  releasedPayment: payPaid.status,
  amount: `${released.amount} ${released.asset}`,
  fee: `${released.fee} ${released.asset}`,
};
console.log(JSON.stringify(summary, null, 2));

if (released.status !== "RELEASED") throw new Error(`Expected RELEASED, got ${released.status}`);
if (nodePaid.status !== "Paid") throw new Error(`Expected invoice Paid, got ${nodePaid.status}`);
if (payPaid.status !== "Success") throw new Error(`Expected payment Success, got ${payPaid.status}`);
console.log("REAL APP E2E PASSED");
