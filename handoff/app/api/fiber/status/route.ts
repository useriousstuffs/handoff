import { getFiberStatus } from "@/lib/domain/status";
import { jsonHandler } from "@/lib/http/handler";

export const dynamic = "force-dynamic";

export async function GET() {
  return jsonHandler(async () => getFiberStatus());
}
