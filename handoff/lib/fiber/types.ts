export type Hex = `0x${string}`;

export type Currency = "Fibb" | "Fibt" | "Fibd";

export type InvoiceStatus = "Open" | "Cancelled" | "Expired" | "Received" | "Paid";

export type PaymentStatus = "Created" | "Inflight" | "Success" | "Failed";

export type CkbScript = {
  code_hash: string;
  hash_type: string;
  args: string;
};

export type NewInvoiceParams = {
  amount: Hex;
  description?: string;
  currency: Currency;
  payment_hash?: Hex;
  payment_preimage?: Hex;
  expiry?: Hex;
  final_expiry_delta?: Hex;
  udt_type_script?: CkbScript;
  hash_algorithm?: "sha256" | "ckb_hash";
  allow_mpp?: boolean;
  allow_trampoline_routing?: boolean;
};

export type InvoiceData = {
  timestamp?: Hex;
  payment_hash?: Hex;
  attrs?: unknown[];
};

export type CkbInvoice = {
  currency?: Currency;
  amount?: Hex;
  signature?: string | null;
  data?: InvoiceData;
};

export type InvoiceResult = {
  invoice_address: string;
  invoice: unknown;
};

export type GetInvoiceResult = InvoiceResult & {
  status: InvoiceStatus;
};

export type PaymentResult = {
  payment_hash: Hex;
  payment_preimage?: Hex | null;
  status: PaymentStatus;
  created_at?: Hex;
  last_updated_at?: Hex;
  failed_error?: string | null;
  fee?: Hex;
};

export type SendPaymentParams = {
  invoice?: string;
  target_pubkey?: string;
  amount?: Hex;
  payment_hash?: Hex;
  keysend?: boolean;
  udt_type_script?: CkbScript;
  max_fee_amount?: Hex;
  max_fee_rate?: Hex;
  timeout?: Hex;
  final_tlc_expiry_delta?: Hex;
};

export type ChannelState = {
  state_name?: string;
  /**
   * Pipe-joined flags, e.g. "OUR_INIT_SENT|INIT_SENT". Absent on ChannelReady/Stale.
   * FNN 0.10.1 serialises a string; the Fiber docs show an array for the same field,
   * and `lib/fiber/rpc.ts` accepts both, so the type must too.
   */
  state_flags?: string | string[];
};

export type Channel = {
  channel_id?: string;
  pubkey?: string;
  local_balance?: Hex;
  remote_balance?: Hex;
  funding_udt_type_script?: CkbScript | null;
  state?: ChannelState;
};

export type ListChannelsResult = {
  channels: Channel[];
};

export type NodeInfo = {
  version: string;
  pubkey?: string;
  chain_hash?: string;
  channel_count?: Hex;
  peers_count?: Hex;
};

export type ConnectPeerParams = {
  address?: string;
  pubkey?: string;
  save?: boolean;
  addr_type?: "tcp" | "ws" | "wss";
};

export type InvoiceAttribute = Record<string, unknown>;

/** The subset of a parsed invoice this app validates (fiber-json-types/src/invoice.rs). */
export type ParsedInvoice = {
  currency: Currency;
  amount?: Hex | null;
  data?: {
    payment_hash?: string;
    attrs?: InvoiceAttribute[];
  };
};

export type ParseInvoiceResult = {
  invoice: ParsedInvoice;
};

export type OpenChannelParams = {
  pubkey: string;
  funding_amount: Hex;
  public?: boolean;
  funding_udt_type_script?: CkbScript;
};
