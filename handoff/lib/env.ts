import { z } from "zod";
import { assertServerOnly } from "@/lib/utils/server-guard";

assertServerOnly("lib/env");

const scriptSchema = z.object({
  code_hash: z.string().regex(/^0x[0-9a-fA-F]{64}$/, "code_hash must be 32-byte hex"),
  hash_type: z.string().min(1),
  args: z.string().regex(/^0x[0-9a-fA-F]*$/, "args must be 0x-prefixed hex"),
});

const onVercel = Boolean(process.env.VERCEL);

const envSchema = z.object({
  // `demo` runs the in-process rail (lib/fiber/demo-rail.ts); anything else must be a URL.
  // A serverless host has no local node, so `demo` is the default there.
  //
  // Elsewhere the default is the **mock rail** the README tells you to start
  // (`npm run mock:fiber`), because that is the zero-config path for a fresh checkout.
  // Real Fiber mode sets 8227/8237 through `npm run serve:real` or `.env.local`, and the
  // e2e scripts set their own endpoints.
  FIBER_RPC_URL: z
    .union([z.literal("demo"), z.string().url()])
    .default(onVercel ? "demo" : "http://127.0.0.1:18227"),
  FIBER_RPC_TOKEN: z.string().min(1).optional(),
  PAYER_RPC_URL: z
    .union([z.literal("demo"), z.string().url()])
    .default(onVercel ? "demo" : "http://127.0.0.1:18228"),
  PAYER_RPC_TOKEN: z.string().min(1).optional(),
  DEMO_MODE: z.enum(["true", "false"]).default("true"),
  DEMO_PAYER: z.enum(["true", "false"]).default("true"),
  DEMO_ASSET: z.enum(["CKB", "UDT", "RUSD"]).default("CKB"),
  DEMO_AUTOSEED: z.enum(["true", "false"]).optional(),
  /** UDT rail: the token's type script. `RUSD_TYPE_SCRIPT` is kept as a legacy alias. */
  UDT_TYPE_SCRIPT: z.string().optional(),
  /** Display ticker for the UDT rail, e.g. `cWBTC`. */
  UDT_SYMBOL: z.string().min(1).max(12).optional(),
  RUSD_TYPE_SCRIPT: z.string().optional(),
  // Optional shared store for serverless hosts (Vercel KV / Upstash Redis REST).
  KV_REST_API_URL: z.string().url().optional(),
  KV_REST_API_TOKEN: z.string().min(1).optional(),
  UPSTASH_REDIS_REST_URL: z.string().url().optional(),
  UPSTASH_REDIS_REST_TOKEN: z.string().min(1).optional(),
  FEE_BPS: z.coerce.number().int().min(0).max(1000).default(100),
  PAYER_MAX_FEE_BPS: z.coerce.number().int().min(0).max(1000).default(100),
  PAYMENT_TIMEOUT_SECONDS: z.coerce.number().int().min(10).max(600).default(90),
  // Serverless hosts have a read-only project directory; /tmp is the only writable place.
  DATA_DIR: z
    .string()
    .min(1)
    .default(onVercel ? "/tmp/handoff" : "./data"),
  NEXT_PUBLIC_APP_URL: z.string().url().default("http://localhost:3000"),
});

export type AssetSymbol = "CKB" | "UDT" | "RUSD";
/** `RUSD` is the legacy name of the same UDT rail; both settle the configured token. */
export function normalizeAsset(asset: AssetSymbol): "CKB" | "UDT" {
  return asset === "CKB" ? "CKB" : "UDT";
}
export type RusdTypeScript = z.infer<typeof scriptSchema>;

export type AppEnv = {
  fiberRpcUrl: string;
  fiberRpcToken: string | null;
  payerRpcUrl: string;
  payerRpcToken: string | null;
  demoMode: boolean;
  demoPayer: boolean;
  /** Normalized rail: `CKB` or `UDT` (never the legacy `RUSD` name). */
  demoAsset: "CKB" | "UDT";
  /** Ticker shown in the UI for the configured rail, e.g. `CKB` or `cWBTC`. */
  assetSymbol: string;
  demoAutoSeed: boolean;
  udtTypeScript: RusdTypeScript | null;
  /** Shared JSON-document store when KV/Redis REST is configured; otherwise a file. */
  kvRest: { url: string; token: string } | null;
  feeBps: number;
  payerMaxFeeBps: number;
  paymentTimeoutSeconds: number;
  dataDir: string;
  appUrl: string;
};

let cached: AppEnv | null = null;

/**
 * Vercel KV and Upstash both expose the same REST protocol. Either pair of
 * variables turns the file store into a shared one; without them the app keeps
 * using `DATA_DIR`.
 */
function resolveKvRest(value: {
  KV_REST_API_URL?: string | undefined;
  KV_REST_API_TOKEN?: string | undefined;
  UPSTASH_REDIS_REST_URL?: string | undefined;
  UPSTASH_REDIS_REST_TOKEN?: string | undefined;
}): { url: string; token: string } | null {
  if (value.KV_REST_API_URL && value.KV_REST_API_TOKEN) {
    return { url: value.KV_REST_API_URL, token: value.KV_REST_API_TOKEN };
  }
  if (value.UPSTASH_REDIS_REST_URL && value.UPSTASH_REDIS_REST_TOKEN) {
    return { url: value.UPSTASH_REDIS_REST_URL, token: value.UPSTASH_REDIS_REST_TOKEN };
  }
  return null;
}

export function getEnv(): AppEnv {
  if (cached) return cached;

  const raw = envSchema.safeParse(process.env);
  if (!raw.success) {
    const details = raw.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid environment: ${details}`);
  }

  const value = raw.data;
  const rawScript = value.UDT_TYPE_SCRIPT ?? value.RUSD_TYPE_SCRIPT;
  let udtTypeScript: RusdTypeScript | null = null;

  if (rawScript && rawScript.trim() !== "") {
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawScript);
    } catch {
      throw new Error("UDT_TYPE_SCRIPT must be valid JSON");
    }
    const script = scriptSchema.safeParse(parsed);
    if (!script.success) {
      throw new Error("UDT_TYPE_SCRIPT must contain code_hash, hash_type and args");
    }
    udtTypeScript = script.data;
  }

  // `RUSD` was the original name of the single UDT rail; it still configures the
  // same thing, so treat it as `UDT` everywhere below.
  const demoAsset: "CKB" | "UDT" = value.DEMO_ASSET === "CKB" ? "CKB" : "UDT";
  if (demoAsset === "UDT" && !udtTypeScript) {
    throw new Error("DEMO_ASSET=UDT requires UDT_TYPE_SCRIPT (or the legacy RUSD_TYPE_SCRIPT)");
  }

  cached = {
    fiberRpcUrl: value.FIBER_RPC_URL,
    fiberRpcToken: value.FIBER_RPC_TOKEN ?? null,
    payerRpcUrl: value.PAYER_RPC_URL,
    payerRpcToken: value.PAYER_RPC_TOKEN ?? null,
    demoMode: value.DEMO_MODE === "true",
    demoPayer: value.DEMO_PAYER === "true",
    demoAsset,
    assetSymbol:
      demoAsset === "CKB" ? "CKB" : (value.UDT_SYMBOL ?? (value.DEMO_ASSET === "RUSD" ? "RUSD" : "UDT")),
    // A hosted demo starts with an empty /tmp, so it seeds itself unless told not to.
    demoAutoSeed: value.DEMO_AUTOSEED
      ? value.DEMO_AUTOSEED === "true"
      : Boolean(process.env.VERCEL),
    kvRest: resolveKvRest(value),
    udtTypeScript,
    feeBps: value.FEE_BPS,
    payerMaxFeeBps: value.PAYER_MAX_FEE_BPS,
    paymentTimeoutSeconds: value.PAYMENT_TIMEOUT_SECONDS,
    dataDir: value.DATA_DIR,
    appUrl: value.NEXT_PUBLIC_APP_URL,
  };

  return cached;
}
