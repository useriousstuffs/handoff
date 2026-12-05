import { createHash, randomBytes } from "node:crypto";
import http from "node:http";
import { pathToFileURL } from "node:url";

type Role = "escrow" | "payer";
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

type SharedState = {
  invoices: Map<string, InvoiceRecord>;
  byAddress: Map<string, InvoiceRecord>;
  /**
   * Payment sessions are per node, mirroring FNN: the payer owns the sender
   * session while the merchant node has none for an incoming hold
   * (`Payment session not found`). Invoices are shared because both roles in the
   * demo observe the same invoice.
   */
  payments: Record<Role, Map<string, PaymentRecord>>;
  escrowChannel: Channel;
  payerChannel: Channel;
};

const UNIT = 100_000_000n;

class RpcError extends Error {
  constructor(
    public readonly code: number,
    message: string,
  ) {
    super(message);
  }
}

function hex(value: bigint): string {
  if (value < 0n) throw new RpcError(-32000, "negative amount");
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
    throw new RpcError(-32602, `${field} is required`);
  }
  return value;
}

function asHex(value: unknown, field: string): string {
  const text = asString(value, field);
  if (!/^0x[0-9a-fA-F]+$/.test(text)) throw new RpcError(-32602, `${field} must be hex`);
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
        attrs: [],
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

function createState(): SharedState {
  return {
    invoices: new Map(),
    byAddress: new Map(),
    payments: { escrow: new Map(), payer: new Map() },
    escrowChannel: { local: 1_000n * UNIT, remote: 500n * UNIT },
    payerChannel: { local: 500n * UNIT, remote: 1_000n * UNIT },
  };
}

function updatePaymentEverywhere(
  state: SharedState,
  paymentHash: string,
  update: (payment: PaymentRecord) => void,
): void {
  for (const role of ["escrow", "payer"] as const) {
    const payment = state.payments[role].get(paymentHash);
    if (payment) update(payment);
  }
}

function handle(
  state: SharedState,
  role: Role,
  method: string,
  rawParams: unknown,
): unknown {
  const params = asRecord(Array.isArray(rawParams) ? (rawParams[0] ?? {}) : {});

  switch (method) {
    case "node_info":
      return {
        version: "0.10.1",
        pubkey: `0x${role.padEnd(64, "0")}`,
        // Testnet genesis hash, matching this mock's `fibt` invoice addresses.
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
        throw new RpcError(-32602, "payment_hash and payment_preimage are mutually exclusive");
      }

      const preimage = suppliedPreimage ?? (suppliedHash ? undefined : randomHex());
      const paymentHash = suppliedHash ?? hashHex(preimage as string);
      const expirySeconds = params.expiry ? Number(BigInt(asHex(params.expiry, "expiry"))) : 900;

      if (state.invoices.has(paymentHash)) {
        throw new RpcError(-32000, "invoice already exists");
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
      if (!invoice) throw new RpcError(-32000, "invoice not found");
      refreshInvoice(invoice);
      return invoiceView(invoice);
    }

    case "settle_invoice": {
      const paymentHash = asString(params.payment_hash, "payment_hash");
      const preimage = asString(params.payment_preimage, "payment_preimage");
      const invoice = state.invoices.get(paymentHash);
      if (!invoice) throw new RpcError(-32000, "invoice not found");
      if (hashHex(preimage) !== paymentHash) {
        throw new RpcError(-32000, "preimage does not match payment hash");
      }
      if (invoice.status !== "Received") {
        throw new RpcError(-32000, `invoice is not received (status ${invoice.status})`);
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
      if (!invoice) throw new RpcError(-32000, "invoice not found");
      if (invoice.status === "Paid") throw new RpcError(-32000, "invoice is already paid");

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
        if (!invoice) throw new RpcError(-32000, "invoice not found");
        refreshInvoice(invoice);
        if (invoice.status !== "Open") {
          throw new RpcError(-32000, `invoice is not open (status ${invoice.status})`);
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

      throw new RpcError(-32602, "invoice or keysend payment is required");
    }

    case "get_payment": {
      const paymentHash = asString(params.payment_hash, "payment_hash");
      const payment = state.payments[role].get(paymentHash);
      // Real FNN message shape: "Payment session not found: Hash256(0x..)".
      if (!payment) throw new RpcError(-32000, `Payment session not found: Hash256(${paymentHash})`);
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

  throw new RpcError(-32601, `method not found: ${method}`);
}

function createServer(state: SharedState, role: Role): http.Server {
  return http.createServer((request, response) => {
    if (request.method !== "POST") {
      response.writeHead(405, { "content-type": "text/plain" });
      response.end("POST only");
      return;
    }

    let body = "";
    request.on("data", (chunk) => {
      body += chunk.toString();
    });
    request.on("end", () => {
      let id: unknown = null;
      try {
        const payload = JSON.parse(body) as {
          id?: unknown;
          method?: string;
          params?: unknown;
        };
        id = payload.id ?? null;
        if (typeof payload.method !== "string") {
          throw new RpcError(-32600, "method is required");
        }
        const result = handle(state, role, payload.method, payload.params);
        response.writeHead(200, { "content-type": "application/json" });
        response.end(JSON.stringify({ jsonrpc: "2.0", id, result }));
      } catch (error) {
        const rpcError =
          error instanceof RpcError
            ? error
            : new RpcError(-32603, error instanceof Error ? error.message : "internal error");
        response.writeHead(200, { "content-type": "application/json" });
        response.end(
          JSON.stringify({
            jsonrpc: "2.0",
            id,
            error: { code: rpcError.code, message: rpcError.message },
          }),
        );
      }
    });
  });
}

function listen(server: http.Server, port: number): Promise<void> {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => resolve());
  });
}

function closeServer(server: http.Server): Promise<void> {
  return new Promise((resolve) => {
    if (!server.listening) {
      resolve();
      return;
    }
    server.close(() => resolve());
  });
}

export type MockFiber = {
  escrowUrl: string;
  payerUrl: string;
  close: () => Promise<void>;
};

export async function startMockFiber(
  options: { escrowPort?: number; payerPort?: number } = {},
): Promise<MockFiber> {
  const state = createState();
  const escrowPort = options.escrowPort ?? 18227;
  const payerPort = options.payerPort ?? 18228;
  const escrowServer = createServer(state, "escrow");
  const payerServer = createServer(state, "payer");

  await Promise.all([listen(escrowServer, escrowPort), listen(payerServer, payerPort)]);

  return {
    escrowUrl: `http://127.0.0.1:${escrowPort}`,
    payerUrl: `http://127.0.0.1:${payerPort}`,
    close: async () => {
      await Promise.all([closeServer(escrowServer), closeServer(payerServer)]);
    },
  };
}

const entry = process.argv[1];
if (entry && import.meta.url === pathToFileURL(entry).href) {
  startMockFiber()
    .then((mock) => {
      process.stdout.write(
        `[mock-fiber] escrow ${mock.escrowUrl}\n[mock-fiber] payer ${mock.payerUrl}\n`,
      );
      const shutdown = () => {
        void mock.close().then(() => process.exit(0));
      };
      process.on("SIGINT", shutdown);
      process.on("SIGTERM", shutdown);
    })
    .catch((error) => {
      process.stderr.write(`${error instanceof Error ? error.stack : String(error)}\n`);
      process.exit(1);
    });
}

