// Real meter proof: start a session on a live listing, drip N keysend ticks through
// the running app, stop it, and confirm the channel actually moved that much.
// Requires: app on :3000 (real mode), payer FNN on 8237, escrow FNN on 8227.
const BASE = process.env.BASE ?? "http://127.0.0.1:3000";
const ESCROW_RPC = process.env.ESCROW_RPC ?? "http://127.0.0.1:8227";
const PAYER_RPC = process.env.PAYER_RPC ?? "http://127.0.0.1:8237";

import { ensurePeers } from "./lib/real-peers.mjs";

const request = async (path, method, body) => {
  const response = await fetch(`${BASE}${path}`, {
    method,
    headers: body === undefined ? {} : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  let payload = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = { raw: text };
  }
  return { status: response.status, payload };
};
const get = (path) => request(path, "GET");
const post = (path, body = {}) => request(path, "POST", body);

const rpc = async (method, params = []) => {
  const response = await fetch(PAYER_RPC, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: Date.now(), method, params }),
  });
  const payload = await response.json();
  if (payload.error) throw new Error(`${method}: ${payload.error.message}`);
  return payload.result;
};

console.log("peers:", JSON.stringify(await ensurePeers({ escrowRpc: ESCROW_RPC, payerRpc: PAYER_RPC })));

const listings = (await get("/api/handoffs")).payload.data.handoffs;
// Metering needs a listing that actually advertises a per-unit rental price; an
// escrow-only listing refuses the meter with 409 by design.
const listing = listings.find(
  (entry) => entry.status === "OPEN" && entry.rentPrice && entry.mode !== "SALE",
);
if (!listing) throw new Error("no OPEN rentable listing to meter (run npm run seed first)");
console.log(
  `listing ${listing.id} @ ${listing.rentPrice} ${listing.asset}/unit (mode ${listing.mode ?? "BOTH"})`,
);

// Close a meter left running by an earlier crash so the run is repeatable.
const existing = await get(`/api/sessions?handoffId=${listing.id}`);
for (const stale of existing.payload?.data?.sessions ?? []) {
  if (stale.status === "RUNNING") {
    const closed = await post(`/api/sessions/${stale.id}/stop`);
    console.log(`closed stale meter ${stale.id}:`, closed.status);
  }
}

const started = await post("/api/sessions", { handoffId: listing.id, maxUnits: 4 });
console.log("start:", started.status, JSON.stringify(started.payload.data ?? started.payload));
if (started.status !== 200) process.exit(1);
const session = started.payload.data;

// A second start on the same handoff must be refused: two meters would bill twice.
const duplicate = await post("/api/sessions", { handoffId: listing.id, maxUnits: 2 });
console.log("duplicate start:", duplicate.status, duplicate.payload?.error?.code ?? "-");

const balances = async () => {
  const list = await rpc("list_channels", [{}]);
  // A payment to the same peer can take either channel, so sum both sides across
  // every channel rather than assuming the one the session started on.
  return list.channels.reduce(
    (acc, channel) => ({
      local: acc.local + BigInt(channel.local_balance ?? "0x0"),
      remote: acc.remote + BigInt(channel.remote_balance ?? "0x0"),
    }),
    { local: 0n, remote: 0n },
  );
};
const before = await balances();
console.log("channels before:", String(before.local), "/", String(before.remote));

const ticks = [];
for (let i = 0; i < 3; i++) {
  const tick = await post(`/api/sessions/${session.id}/tick`);
  if (tick.status !== 200) {
    console.log("tick failed:", tick.status, JSON.stringify(tick.payload));
    break;
  }
  const view = tick.payload.data;
  ticks.push({ units: view.unitsUsed, spent: view.spent, status: view.status });
  console.log(`tick ${view.unitsUsed}/${view.maxUnits}: spent ${view.spent} ${view.asset}`);
}

const stopped = await post(`/api/sessions/${session.id}/stop`);
const finalView = stopped.payload.data;
console.log("stopped:", stopped.status, finalView.status, "units:", finalView.unitsUsed, "spent:", finalView.spent);

const after = await balances();
console.log("channels after: ", String(after.local), "/", String(after.remote));
console.log("tick hashes:", finalView.ticks.map((entry) => entry.paymentHash.slice(0, 12)).join(", "));

const perUnit = Number(finalView.amountPerUnit);
const expected = perUnit * finalView.unitsUsed;
const ok =
  finalView.unitsUsed === 3 &&
  ticks.length === 3 &&
  Math.abs(Number(finalView.spent) - expected) < 1e-9 &&
  finalView.ticks.filter((entry) => entry.status === "Success").length === 3 &&
  duplicate.status === 409 &&
  after.remote - before.remote === BigInt(Math.round(perUnit * finalView.unitsUsed * 1e8));
console.log(
  JSON.stringify(
    {
      sessionId: session.id,
      perUnit,
      units: finalView.unitsUsed,
      spent: finalView.spent,
      remoteDelta: String(after.remote - before.remote),
      ok,
    },
    null,
    2,
  ),
);
console.log(ok ? "METER=PASS" : "METER=FAIL");
process.exit(ok ? 0 : 1);
