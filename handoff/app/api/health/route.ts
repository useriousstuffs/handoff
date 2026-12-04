import { getFiberStatus } from "@/lib/domain/status";
import { getEnv } from "@/lib/env";
import { jsonHandler } from "@/lib/http/handler";

export const dynamic = "force-dynamic";

export async function GET() {
  return jsonHandler(async () => {
    const env = getEnv();
    try {
      return {
        status: "ok" as const,
        demoMode: env.demoMode,
        asset: env.demoAsset,
        fiber: await getFiberStatus(),
      };
    } catch {
      return {
        status: "degraded" as const,
        demoMode: env.demoMode,
        asset: env.demoAsset,
        fiber: null,
      };
    }
  });
}
