import { getFiberStatus } from "@/lib/domain/status";
import { getEnv } from "@/lib/env";
import { jsonHandler } from "@/lib/http/handler";

export const dynamic = "force-dynamic";

export async function GET() {
  return jsonHandler(async () => {
    const env = getEnv();
    // Asset and demo flags are deployment config, so they are returned even when
    // the Fiber node is unreachable. `fiber` is null in that case.
    try {
      return {
        status: "ok" as const,
        demoMode: env.demoMode,
        demoPayer: env.demoPayer,
        asset: env.demoAsset,
        fiber: await getFiberStatus(),
      };
    } catch {
      return {
        status: "degraded" as const,
        demoMode: env.demoMode,
        demoPayer: env.demoPayer,
        asset: env.demoAsset,
        fiber: null,
      };
    }
  });
}
