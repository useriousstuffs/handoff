import { getAssetConfig } from "@/lib/fiber";
import { getFiberStatus } from "@/lib/domain/status";
import { HOLD_WINDOW_MS } from "@/lib/domain/orders";
import { getEnv } from "@/lib/env";
import { jsonHandler } from "@/lib/http/handler";

export const dynamic = "force-dynamic";

export async function GET() {
  return jsonHandler(async () => {
    const env = getEnv();
    // Asset, fee and demo flags are deployment config, so they are returned even when
    // the Fiber node is unreachable. `fiber` is null in that case.
    const config = {
      demoMode: env.demoMode,
      demoPayer: env.demoPayer,
      asset: getAssetConfig().symbol,
      feeBps: env.feeBps,
      holdWindowHours: HOLD_WINDOW_MS / 3_600_000,
      // Which build answered: lets an operator confirm a redeploy is live.
      commit: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? null,
    };
    try {
      return { status: "ok" as const, ...config, fiber: await getFiberStatus() };
    } catch {
      return { status: "degraded" as const, ...config, fiber: null };
    }
  });
}
