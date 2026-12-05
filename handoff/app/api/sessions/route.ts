import { startSession } from "@/lib/domain/sessions";
import { jsonHandler } from "@/lib/http/handler";
import { parseJsonBody, startSessionSchema } from "@/lib/http/validation";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  return jsonHandler(async () => {
    const input = await parseJsonBody(request, startSessionSchema);
    return startSession(input);
  });
}
