import { createHash, randomBytes } from "node:crypto";

const ESCROW = process.env.ESCROW_RPC ?? "http://127.0.0.1:8227";
const PAYER = process.env.PAYER_RPC ?? "http://127.0.0.1:8237";
const ESCROW_PUBKEY =
  process.env.ESCROW_PUBKEY ??
  "02bb8f260c127f1d58117cfe2fa13de73e8faa4b78d9bd97c0673d9492d5b2c069";
const RUSD = process.env.RUSD_SCRIPT
  ? JSON.parse(process.env.RUSD_SCRIPT)
  : {
      code_hash:
        "0x1142755a044bf2ee358cba9f2da187ce928c91cd4dc8692ded0337efa677d21a",
      hash_type: "type",
      args: "0x878fcc6f1f08d48e87bb1c3b3d5083f23f8a39c5d5c764f253b55b998526439b",
    };
const CHANNEL_RUSD = "0x3b9aca00"; // 10 RUSD
const PAY_RUSD = "0x1dcd6500"; // 5 RUSD
const CKB_RPC = process.env.CKB_RPC ?? "https://testnet.ckbapp.dev/";
const PAYER_LOCK_ARG =
  process.env.PAYER_LOCK_ARG ?? "0x737bcd5f23b7b024fa47f237176d4138c916c880";
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function hexToBigInt(value) {
  return BigInt(`0x${Buffer.from(value.slice(2), "hex").reverse().toString("hex")}`);
}

async function payerRusdBalance() {
  const payload = await fetch(CKB_RPC, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "get_cells",
      params: [{ script: RUSD, script_type: "type" }, "asc", "0x64"],
    }),
  }).then((response) => response.json());
  if (payload.error) throw new Error(`get_cells: ${payload.error.message}`);

  return payload.result.objects
    .filter((cell) => cell.output.lock.args === PAYER_LOCK_ARG)
    .reduce((total, cell) => total + hexToBigInt(cell.output_data), 0n);
}

const balance = await payerRusdBalance();
console.log(`payer RUSD balance: ${balance} base units`);
if (balance < BigInt(PAY_RUSD)) {
  console.error(
    [
      "Payer has no spendable RUSD, so an RUSD channel cannot be funded yet.",
      "Payer: ckt1qzda0cr08m85hc8jlnfp3zer7xulejywt49kt2rr0vthywaa50xwsqtn00x47gahkqj053ljxutk6sfceytv3qqeatkj0",
      "Blocked by the Stable++ faucet error 26: docs/evidence/2026-12-04-rusd-blocked.md",
      "Re-run this script after RUSD arrives.",
    ].join("\n"),
  );
  process.exit(1);
}

async function rpc(url, method, params = []) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: Date.now(), method, params }),
  });
  const payload = await response.json();
  if (payload.error) throw new Error(`${method}: ${payload.error.message}`);
  return payload.result;
}

async function waitFor(label, fn, predicate, attempts = 30) {
  for (let i = 0; i < attempts; i++) {
    const value = await fn();
    console.log(`${label} ${i}: ${JSON.stringify(value)}`);
    if (predicate(value)) return value;
    await sleep(2000);
  }
  throw new Error(`${label} did not reach the expected state`);
}

const channels = await rpc(PAYER, "list_channels", [{}]);
const rusdChannel = channels.channels.find(
  (channel) =>
    channel.funding_udt_type_script &&
    channel.funding_udt_type_script.code_hash === RUSD.code_hash &&
    channel.funding_udt_type_script.args === RUSD.args,
);

if (!rusdChannel) {
  console.log("Opening a 10 RUSD channel to the escrow node…");
  const opened = await rpc(PAYER, "open_channel", [
    {
      pubkey: ESCROW_PUBKEY,
      funding_amount: CHANNEL_RUSD,
      funding_udt_type_script: RUSD,
      public: false,
    },
  ]);
  console.log("open_channel:", JSON.stringify(opened));
}

await waitFor(
  "RUSD channel",
  async () => {
    const result = await rpc(PAYER, "list_channels", [{}]);
    return result.channels.find(
      (channel) =>
        channel.funding_udt_type_script?.code_hash === RUSD.code_hash &&
        channel.funding_udt_type_script?.args === RUSD.args &&
        channel.state?.state_name === "ChannelReady",
    );
  },
  (channel) => Boolean(channel),
);

const preimage = `0x${randomBytes(32).toString("hex")}`;
const paymentHash = `0x${createHash("sha256")
  .update(Buffer.from(preimage.slice(2), "hex"))
  .digest("hex")}`;

const invoice = await rpc(ESCROW, "new_invoice", [
  {
    amount: PAY_RUSD,
    currency: "Fibt",
    description: "Handoff real RUSD smoke",
    payment_hash: paymentHash,
    hash_algorithm: "sha256",
    expiry: "0x384",
    final_expiry_delta: "0x5265C00",
    udt_type_script: RUSD,
    allow_trampoline_routing: true,
  },
]);
console.log("invoice:", invoice.invoice_address);

const payment = await rpc(PAYER, "send_payment", [
  {
    invoice: invoice.invoice_address,
    udt_type_script: RUSD,
    max_fee_amount: "0xf4240",
    timeout: "0x3c",
  },
]);
console.log("send_payment:", JSON.stringify(payment));

await waitFor(
  "invoice",
  () => rpc(ESCROW, "get_invoice", [{ payment_hash: paymentHash }]),
  (result) => result.status === "Received",
);
await waitFor(
  "payment",
  () => rpc(PAYER, "get_payment", [{ payment_hash: paymentHash }]),
  (result) => result.status === "Inflight" || result.status === "Success",
);

await rpc(ESCROW, "settle_invoice", [
  { payment_hash: paymentHash, payment_preimage: preimage },
]);
const settledInvoice = await waitFor(
  "settled invoice",
  () => rpc(ESCROW, "get_invoice", [{ payment_hash: paymentHash }]),
  (result) => result.status === "Paid",
);
const settledPayment = await waitFor(
  "settled payment",
  () => rpc(PAYER, "get_payment", [{ payment_hash: paymentHash }]),
  (result) => result.status === "Success",
);
console.log(
  JSON.stringify(
    {
      paymentHash,
      invoice: settledInvoice.status,
      payment: settledPayment.status,
    },
    null,
    2,
  ),
);
