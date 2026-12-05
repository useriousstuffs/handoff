import { createHash, randomBytes } from "node:crypto";
import { assertServerOnly } from "@/lib/utils/server-guard";

assertServerOnly("lib/fiber/demo-rail");

/**
 * In-process stand-in for a Fiber node.
 *
 * The HTTP simulator in `scripts/mock-fiber.ts` needs two listening ports, which a
 * serverless host cannot provide. This module holds the same state machine as a
 * pure function so a deployment can run with `FIBER_RPC_URL=demo` and no external
 * node. Calls mirror the JSON-RPC methods the app uses, with the same shapes and
 * error strings, so `FiberRpcClient` behaves identically against either transport.
 */
export type DemoRole = "escrow" | "payer";
type InvoiceStatus = "Open" | "Cancelled" | "Expired" | "Received" | "Paid";
type PaymentStatus = "Created" | "Inflight" | "Success" | "Failed";

type InvoiceRecord = {
  address: string;
  paymentHash: string;
  preimage?: string;
  amount: bigint;
  currency: string;
  status: InvoiceStatus;
  expiresAt: number;
  description?: string;
  udtTypeScript?: unknown;
};

type PaymentRecord = {
  paymentHash: string;
  invoiceAddress?: string;
  status: PaymentStatus;
  failedError?: string;
  fee: bigint;
  createdAt: number;
  updatedAt: number;
};

type Channel = { local: bigint; remote: bigint };

export type DemoState = {
  invoices: Map<string, InvoiceRecord>;
  byAddress: Map<string, InvoiceRecord>;
  /**
   * Payment sessions are per node, mirroring FNN: the payer owns the sender
   * session while the merchant node has none for an incoming hold
   * (`Payment session not found`). Invoices are shared because both roles in the
   * demo observe the same invoice.
   */
  payments: Record<DemoRole, Map<string, PaymentRecord>>;
  escrowChannel: Channel;
  payerChannel: Channel;
};

const UNIT = 100_000_000n;

export class DemoRpcError extends Error {
  constructor(
    public readonly code: number,
    message: string,
  ) {
    super(message);
    this.name = "DemoRpcError";
  }
}

function hex(value: bigint): string {
  if (value < 0n) throw new DemoRpcError(-32000, "negative amount");
  return `0x${value.toString(16)}`;
}

function hashHex(preimage: string): string {
  const raw = preimage.startsWith("0x") ? preimage.slice(2) : preimage;
  return `0x${createHash("sha256").update(Buffer.from(raw, "hex")).digest("hex")}`;
}

function randomHex(): string {
  return `0x${randomBytes(32).toString("hex")}`;
}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
}

function asString(value: unknown, field: string): string {
  if (typeof value !== "string" || value.length === 0) {
    throw new DemoRpcError(-32602, `${field} is required`);
  }
  return value;
}

function asHex(value: unknown, field: string): string {
  const text = asString(value, field);
  if (!/^0x[0-9a-fA-F]+$/.test(text)) throw new DemoRpcError(-32602, `${field} must be hex`);
  return text;
}

function refreshInvoice(invoice: InvoiceRecord): void {
  if (invoice.status === "Open" && Date.now() > invoice.expiresAt) {
    invoice.status = "Expired";
  }
}

function invoiceView(invoice: InvoiceRecord) {
  return {
    invoice_address: invoice.address,
    invoice: {
      currency: invoice.currency,
      amount: hex(invoice.amount),
      signature: null,
      data: {
        timestamp: hex(BigInt(Date.now())),
        payment_hash: invoice.paymentHash,
        attrs: [] as unknown[],
      },
    },
    status: invoice.status,
  };
}

function paymentView(payment: PaymentRecord) {
  return {
    payment_hash: payment.paymentHash,
    payment_preimage: null,
    status: payment.status,
    created_at: hex(BigInt(payment.createdAt)),
    last_updated_at: hex(BigInt(payment.updatedAt)),
    failed_error: payment.failedError ?? null,
    fee: hex(payment.fee),
  };
}

export function createDemoState(): DemoState {
  return {
    invoices: new Map(),
    byAddress: new Map(),
    payments: { escrow: new Map(), payer: new Map() },
    escrowChannel: { local: 1_000n * UNIT, remote: 500n * UNIT },
    payerChannel: { local: 500n * UNIT, remote: 1_000n * UNIT },
  };
}

function updatePaymentEverywhere(
  state: DemoState,
  paymentHash: string,
  update: (payment: PaymentRecord) => void,
): void {
  for (const role of ["escrow", "payer"] as const) {
    const payment = state.payments[role].get(paymentHash);
    if (payment) update(payment);
  }
}

export function handleDemoRpc(
  state: DemoState,
  role: DemoRole,
  method: string,
  rawParams: unknown,
): unknown {
  const params = asRecord(Array.isArray(rawParams) ? (rawParams[0] ?? {}) : {});

  switch (method) {
    case "node_info":
      return {
        version: "0.10.1",
        pubkey: `0x${role.padEnd(64, "0")}`,
        // Testnet genesis hash, matching this rail's `fibt` invoice addresses.
        chain_hash: "0x10639e0895502b5688a6be8cf69460d76541bfa4821629d86d62ba0aae3f9606",
        channel_count: "0x1",
        peers_count: "0x1",
      };

    case "new_invoice": {
      const amount = BigInt(asHex(params.amount, "amount"));
      const suppliedHash = typeof params.payment_hash === "string" ? params.payment_hash : null;
      const suppliedPreimage =
        typeof params.payment_preimage === "string" ? params.payment_preimage : null;

      if (suppliedHash && suppliedPreimage) {
        throw new DemoRpcError(-32602, "payment_hash and payment_preimage are mutually exclusive");
      }

      const preimage = suppliedPreimage ?? (suppliedHash ? undefined : randomHex());
      const paymentHash = suppliedHash ?? hashHex(preimage as string);
      const expirySeconds = params.expiry ? Number(BigInt(asHex(params.expiry, "expiry"))) : 900;

      if (state.invoices.has(paymentHash)) {
        throw new DemoRpcError(-32000, "invoice already exists");
      }

      const address = `fibtmock1${paymentHash.slice(2, 42)}`;
      const invoice: InvoiceRecord = {
        address,
        paymentHash,
        ...(preimage ? { preimage } : {}),
        amount,
        currency: typeof params.currency === "string" ? params.currency : "Fibt",
        status: "Open",
        expiresAt: Date.now() + expirySeconds * 1000,
        ...(typeof params.description === "string" ? { description: params.description } : {}),
        ...(params.udt_type_script ? { udtTypeScript: params.udt_type_script } : {}),
      };

      state.invoices.set(paymentHash, invoice);
      state.byAddress.set(address, invoice);
      return { invoice_address: address, invoice: invoiceView(invoice).invoice };
    }

    case "get_invoice": {
      const paymentHash = asString(params.payment_hash, "payment_hash");
      const invoice = state.invoices.get(paymentHash);
      if (!invoice) throw new DemoRpcError(-32000, "invoice not found");
      refreshInvoice(invoice);
      return invoiceView(invoice);
    }

    case "settle_invoice": {
      const paymentHash = asString(params.payment_hash, "payment_hash");
      const preimage = asString(params.payment_preimage, "payment_preimage");
      const invoice = state.invoices.get(paymentHash);
      if (!invoice) throw new DemoRpcError(-32000, "invoice not found");
      if (hashHex(preimage) !== paymentHash) {
        throw new DemoRpcError(-32000, "preimage does not match payment hash");
      }
      if (invoice.status !== "Received") {
        throw new DemoRpcError(-32000, `invoice is not received (status ${invoice.status})`);
      }

      invoice.status = "Paid";
      updatePaymentEverywhere(state, paymentHash, (payment) => {
        payment.status = "Success";
        payment.updatedAt = Date.now();
      });

      const subtract = (value: bigint, amount: bigint) => (value > amount ? value - amount : 0n);
      state.escrowChannel = {
        local: state.escrowChannel.local + invoice.amount,
        remote: subtract(state.escrowChannel.remote, invoice.amount),
      };
      state.payerChannel = {
        local: subtract(state.payerChannel.local, invoice.amount),
        remote: state.payerChannel.remote + invoice.amount,
      };
      return {};
    }

    case "cancel_invoice": {
      const paymentHash = asString(params.payment_hash, "payment_hash");
      const invoice = state.invoices.get(paymentHash);
      if (!invoice) throw new DemoRpcError(-32000, "invoice not found");
      if (invoice.status === "Paid") throw new DemoRpcError(-32000, "invoice is already paid");

      invoice.status = "Cancelled";
      updatePaymentEverywhere(state, paymentHash, (payment) => {
        payment.status = "Failed";
        payment.failedError = "invoice cancelled";
        payment.updatedAt = Date.now();
      });
      return invoiceView(invoice);
    }

    case "send_payment": {
      const invoiceAddress = typeof params.invoice === "string" ? params.invoice : null;

      if (invoiceAddress) {
        const invoice = state.byAddress.get(invoiceAddress);
        if (!invoice) throw new DemoRpcError(-32000, "invoice not found");
        refreshInvoice(invoice);
        if (invoice.status !== "Open") {
          throw new DemoRpcError(-32000, `invoice is not open (status ${invoice.status})`);
        }

        const now = Date.now();
        const payment: PaymentRecord = {
          paymentHash: invoice.paymentHash,
          invoiceAddress,
          status: "Inflight",
          fee: 0n,
          createdAt: now,
          updatedAt: now,
        };
        state.payments[role].set(payment.paymentHash, payment);
        invoice.status = "Received";
        return paymentView(payment);
      }

      if (params.keysend === true && typeof params.target_pubkey === "string" && params.amount) {
        const amount = BigInt(asHex(params.amount, "amount"));
        const now = Date.now();
        const payment: PaymentRecord = {
          paymentHash: randomHex(),
          status: "Success",
          fee: 0n,
          createdAt: now,
          updatedAt: now,
        };
        state.payments[role].set(payment.paymentHash, payment);
        state.payerChannel = {
          local: state.payerChannel.local > amount ? state.payerChannel.local - amount : 0n,
          remote: state.payerChannel.remote + amount,
        };
        return paymentView(payment);
      }

      throw new DemoRpcError(-32602, "invoice or keysend payment is required");
    }

    case "get_payment": {
      const paymentHash = asString(params.payment_hash, "payment_hash");
      const payment = state.payments[role].get(paymentHash);
      // Real FNN message shape: "Payment session not found: Hash256(0x..)".
      if (!payment) {
        throw new DemoRpcError(-32000, `Payment session not found: Hash256(${paymentHash})`);
      }
      return paymentView(payment);
    }

    case "list_channels": {
      const channel = role === "escrow" ? state.escrowChannel : state.payerChannel;
      return {
        channels: [
          {
            channel_id: `0x${role}channel`,
            pubkey: `0x${role.padEnd(64, "0")}`,
            funding_udt_type_script: null,
            local_balance: hex(channel.local),
            remote_balance: hex(channel.remote),
            // FNN serializes ChannelState as a tag/content enum: flags are a
            // pipe-joined string (fiber-json-types/src/channel.rs:382).
            state: { state_name: "ChannelReady", state_flags: "PublicChannel" },
          },
        ],
      };
    }

    case "list_peers":
      return {
        peers: [{ pubkey: `0x${role.padEnd(64, "0")}`, address: "/mock" }],
      };

    case "connect_peer":
      return {};

    case "open_channel":
      return { channel_id: `0x${role}channel` };
  }

  throw new DemoRpcError(-32601, `method not found: ${method}`);
}

let sharedState: DemoState | null = null;

/**
 * One rail per server process. Serverless instances each get their own copy, so a
 * payment must be completed on the instance that created the invoice — fine for a
 * single-browser demo, not a shared deployment. Real Fiber mode does not use this.
 */
export function handleDemoCall(role: DemoRole, method: string, params: unknown): unknown {
  sharedState ??= createDemoState();
  return handleDemoRpc(sharedState, role, method, params);
}

