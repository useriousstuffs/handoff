import { z } from "zod";
import { assertServerOnly } from "@/lib/utils/server-guard";

assertServerOnly("lib/env");

const scriptSchema = z.object({
  code_hash: z.string().regex(/^0x[0-9a-fA-F]{64}$/, "code_hash must be 32-byte hex"),
  hash_type: z.string().min(1),
  args: z.string().regex(/^0x[0-9a-fA-F]*$/, "args must be 0x-prefixed hex"),
});

const envSchema = z.object({
  FIBER_RPC_URL: z.string().url().default("http://127.0.0.1:8227"),
  FIBER_RPC_TOKEN: z.string().min(1).optional(),
  PAYER_RPC_URL: z.string().url().default("http://127.0.0.1:8237"),
  PAYER_RPC_TOKEN: z.string().min(1).optional(),
  DEMO_MODE: z.enum(["true", "false"]).default("true"),
  DEMO_PAYER: z.enum(["true", "false"]).default("true"),
  DEMO_ASSET: z.enum(["CKB", "RUSD"]).default("CKB"),
  RUSD_TYPE_SCRIPT: z.string().optional(),
  FEE_BPS: z.coerce.number().int().min(0).max(1000).default(100),
  PAYER_MAX_FEE_BPS: z.coerce.number().int().min(0).max(1000).default(100),
  PAYMENT_TIMEOUT_SECONDS: z.coerce.number().int().min(10).max(600).default(90),
  DATA_DIR: z.string().min(1).default("./data"),
  NEXT_PUBLIC_APP_URL: z.string().url().default("http://localhost:3000"),
});

export type AssetSymbol = "CKB" | "RUSD";
export type RusdTypeScript = z.infer<typeof scriptSchema>;

export type AppEnv = {
  fiberRpcUrl: string;
  fiberRpcToken: string | null;
  payerRpcUrl: string;
  payerRpcToken: string | null;
  demoMode: boolean;
  demoPayer: boolean;
  demoAsset: AssetSymbol;
  rusdTypeScript: RusdTypeScript | null;
  feeBps: number;
  payerMaxFeeBps: number;
  paymentTimeoutSeconds: number;
  dataDir: string;
  appUrl: string;
};

let cached: AppEnv | null = null;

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
  let rusdTypeScript: RusdTypeScript | null = null;

  if (value.RUSD_TYPE_SCRIPT && value.RUSD_TYPE_SCRIPT.trim() !== "") {
    let parsed: unknown;
    try {
      parsed = JSON.parse(value.RUSD_TYPE_SCRIPT);
    } catch {
      throw new Error("RUSD_TYPE_SCRIPT must be valid JSON");
    }
    const script = scriptSchema.safeParse(parsed);
    if (!script.success) {
      throw new Error("RUSD_TYPE_SCRIPT must contain code_hash, hash_type and args");
    }
    rusdTypeScript = script.data;
  }

  if (value.DEMO_ASSET === "RUSD" && !rusdTypeScript) {
    throw new Error("DEMO_ASSET=RUSD requires RUSD_TYPE_SCRIPT");
  }

  cached = {
    fiberRpcUrl: value.FIBER_RPC_URL,
    fiberRpcToken: value.FIBER_RPC_TOKEN ?? null,
    payerRpcUrl: value.PAYER_RPC_URL,
    payerRpcToken: value.PAYER_RPC_TOKEN ?? null,
    demoMode: value.DEMO_MODE === "true",
    demoPayer: value.DEMO_PAYER === "true",
    demoAsset: value.DEMO_ASSET,
    rusdTypeScript,
    feeBps: value.FEE_BPS,
    payerMaxFeeBps: value.PAYER_MAX_FEE_BPS,
    paymentTimeoutSeconds: value.PAYMENT_TIMEOUT_SECONDS,
    dataDir: value.DATA_DIR,
    appUrl: value.NEXT_PUBLIC_APP_URL,
  };

  return cached;
}
