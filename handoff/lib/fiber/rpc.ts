import { z } from "zod";
import { logger } from "@/lib/utils/logger";
import { assertServerOnly } from "@/lib/utils/server-guard";
import { DemoRpcError, handleDemoCall, type DemoRole } from "./demo-rail";
import type {
  Channel,
  ConnectPeerParams,
  GetInvoiceResult,
  InvoiceResult,
  ListChannelsResult,
  NewInvoiceParams,
  NodeInfo,
  OpenChannelParams,
  ParseInvoiceResult,
  PaymentResult,
  SendPaymentParams,
} from "./types";

assertServerOnly("lib/fiber/rpc");

export class FiberRpcError extends Error {
  constructor(
    public readonly method: string,
    public readonly rpcCode: number | null,
    message: string,
  ) {
    super(message);
    this.name = "FiberRpcError";
  }
}

const invoiceStatusSchema = z.enum(["Open", "Cancelled", "Expired", "Received", "Paid"]);
const paymentStatusSchema = z.enum(["Created", "Inflight", "Success", "Failed"]);

const invoiceResultSchema = z.object({
  invoice_address: z.string(),
  invoice: z.unknown(),
});

const getInvoiceResultSchema = invoiceResultSchema.extend({
  status: invoiceStatusSchema,
});

const paymentResultSchema = z
  .object({
    payment_hash: z.string(),
    payment_preimage: z.string().nullable().optional(),
    status: paymentStatusSchema,
    created_at: z.string().optional(),
    last_updated_at: z.string().optional(),
    failed_error: z.string().nullable().optional(),
    fee: z.string().optional(),
  })
  .passthrough();

const parsedInvoiceSchema = z
  .object({
    currency: z.enum(["Fibb", "Fibt", "Fibd"]),
    amount: z.string().nullable().optional(),
    data: z
      .object({
        payment_hash: z.string().optional(),
        attrs: z.array(z.record(z.string(), z.unknown())).optional(),
      })
      .passthrough()
      .optional(),
  })
  .passthrough();

const parseInvoiceResultSchema = z
  .object({
    invoice: parsedInvoiceSchema,
  })
  .passthrough();

const nodeInfoSchema = z
  .object({
    version: z.string(),
    pubkey: z.string().optional(),
    chain_hash: z.string().regex(/^0x[0-9a-fA-F]{64}$/).optional(),
    channel_count: z.string().optional(),
    peers_count: z.string().optional(),
  })
  .passthrough();

const ckbScriptSchema = z
  .object({
    code_hash: z.string(),
    hash_type: z.string(),
    args: z.string(),
  })
  .passthrough();

const channelSchema = z
  .object({
    channel_id: z.string().optional(),
    pubkey: z.string().optional(),
    local_balance: z.string().optional(),
    remote_balance: z.string().optional(),
    funding_udt_type_script: ckbScriptSchema.nullable().optional(),
    state: z
      .object({
        state_name: z.string().optional(),
        // `ChannelState` uses `#[serde(tag = "state_name", content = "state_flags")]`
        // (fiber-json-types/src/channel.rs:382). In v0.10.1 the flags arrive as a
        // single pipe-joined string ("OUR_INIT_SENT|INIT_SENT"); the Fiber docs show
        // an array for the same field, so accept both rather than failing list_channels.
        state_flags: z.union([z.string(), z.array(z.string())]).optional(),
      })
      .passthrough()
      .optional(),
  })
  .passthrough();

const listChannelsSchema = z
  .object({
    channels: z.array(channelSchema),
  })
  .passthrough();

export class FiberRpcClient {
  private nextId = 1;

  constructor(
    private readonly url: string,
    private readonly token: string | null = null,
    private readonly role: DemoRole = "escrow",
  ) {}

  /**
   * `url: "demo"` runs the in-process rail from `./demo-rail` instead of HTTP.
   * Used by deployments that have no Fiber node to talk to; every other value is
   * a real JSON-RPC endpoint.
   */
  private async callDemo<T>(method: string, params: unknown[], startedAt: number): Promise<T> {
    try {
      const result = handleDemoCall(this.role, method, params);
      logger.info("fiber.demo", { method, durationMs: Date.now() - startedAt });
      return result as T;
    } catch (error) {
      if (error instanceof DemoRpcError) {
        logger.warn("fiber.demo.error", {
          method,
          code: error.code,
          message: error.message,
          durationMs: Date.now() - startedAt,
        });
        throw new FiberRpcError(method, error.code, error.message);
      }
      throw error;
    }
  }

  async call<T>(method: string, params: unknown[] = []): Promise<T> {
    const startedAt = Date.now();
    if (this.url === "demo") return this.callDemo<T>(method, params, startedAt);

    const headers: Record<string, string> = { "content-type": "application/json" };
    if (this.token) headers.authorization = `Bearer ${this.token}`;

    try {
      const response = await fetch(this.url, {
        method: "POST",
        headers,
        body: JSON.stringify({ jsonrpc: "2.0", id: this.nextId++, method, params }),
        signal: AbortSignal.timeout(15_000),
        cache: "no-store",
      });

      const text = await response.text();
      let payload: unknown;
      try {
        payload = JSON.parse(text);
      } catch {
        throw new FiberRpcError(method, null, `Non-JSON response (HTTP ${response.status})`);
      }

      if (!response.ok) {
        throw new FiberRpcError(method, response.status, `HTTP ${response.status}`);
      }
      if (typeof payload !== "object" || payload === null) {
        throw new FiberRpcError(method, null, "Invalid JSON-RPC response");
      }

      const record = payload as {
        result?: unknown;
        error?: { code?: number; message?: string };
      };
      if (record.error) {
        throw new FiberRpcError(
          method,
          record.error.code ?? null,
          record.error.message ?? "Fiber RPC error",
        );
      }
      if (!("result" in record)) {
        throw new FiberRpcError(method, null, "Missing JSON-RPC result");
      }

      logger.info("fiber.rpc", { method, durationMs: Date.now() - startedAt });
      return record.result as T;
    } catch (error) {
      if (error instanceof FiberRpcError) {
        logger.warn("fiber.rpc.error", {
          method,
          code: error.rpcCode,
          message: error.message,
          durationMs: Date.now() - startedAt,
        });
        throw error;
      }
      logger.error("fiber.rpc.unavailable", {
        method,
        message: error instanceof Error ? error.message : String(error),
        durationMs: Date.now() - startedAt,
      });
      throw new FiberRpcError(method, null, "Fiber RPC unavailable");
    }
  }

  private parse<T>(value: unknown, schema: z.ZodTypeAny, method: string): T {
    const parsed = schema.safeParse(value);
    if (!parsed.success) {
      throw new FiberRpcError(method, null, `Unexpected ${method} response`);
    }
    return parsed.data as T;
  }

  async nodeInfo(): Promise<NodeInfo> {
    return this.parse<NodeInfo>(await this.call("node_info"), nodeInfoSchema, "node_info");
  }

  async newInvoice(params: NewInvoiceParams): Promise<InvoiceResult> {
    return this.parse<InvoiceResult>(
      await this.call("new_invoice", [params]),
      invoiceResultSchema,
      "new_invoice",
    );
  }

  async getInvoice(paymentHash: string): Promise<GetInvoiceResult> {
    return this.parse<GetInvoiceResult>(
      await this.call("get_invoice", [{ payment_hash: paymentHash }]),
      getInvoiceResultSchema,
      "get_invoice",
    );
  }

  async settleInvoice(paymentHash: string, paymentPreimage: string): Promise<void> {
    await this.call("settle_invoice", [
      { payment_hash: paymentHash, payment_preimage: paymentPreimage },
    ]);
  }

  async cancelInvoice(paymentHash: string): Promise<GetInvoiceResult> {
    return this.parse<GetInvoiceResult>(
      await this.call("cancel_invoice", [{ payment_hash: paymentHash }]),
      getInvoiceResultSchema,
      "cancel_invoice",
    );
  }

  async parseInvoice(invoice: string): Promise<ParseInvoiceResult> {
    return this.parse<ParseInvoiceResult>(
      await this.call("parse_invoice", [{ invoice }]),
      parseInvoiceResultSchema,
      "parse_invoice",
    );
  }

  async sendPayment(params: SendPaymentParams): Promise<PaymentResult> {
    return this.parse<PaymentResult>(
      await this.call("send_payment", [params]),
      paymentResultSchema,
      "send_payment",
    );
  }

  async getPayment(paymentHash: string): Promise<PaymentResult> {
    return this.parse<PaymentResult>(
      await this.call("get_payment", [{ payment_hash: paymentHash }]),
      paymentResultSchema,
      "get_payment",
    );
  }

  async listChannels(): Promise<ListChannelsResult> {
    return this.parse<ListChannelsResult>(
      await this.call("list_channels", [{}]),
      listChannelsSchema,
      "list_channels",
    );
  }

  async connectPeer(params: ConnectPeerParams): Promise<void> {
    await this.call("connect_peer", [params]);
  }

  async openChannel(params: OpenChannelParams): Promise<{ channel_id?: string }> {
    return this.parse<{ channel_id?: string }>(
      await this.call("open_channel", [params]),
      z.object({ channel_id: z.string().optional() }).passthrough(),
      "open_channel",
    );
  }
}

export type { Channel };

