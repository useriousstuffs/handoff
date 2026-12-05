import { listSessions, startSession } from "@/lib/domain/sessions";
import { jsonHandler } from "@/lib/http/handler";
import { parseJsonBody, startSessionSchema } from "@/lib/http/validation";
import { AppError } from "@/lib/http/errors";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return jsonHandler(async () => {
    const handoffId = new URL(request.url).searchParams.get("handoffId");
    if (!handoffId) throw new AppError("VALIDATION_ERROR", "handoffId is required", 400);
    return { sessions: await listSessions(handoffId) };
  });
}

export async function POST(request: Request) {
  return jsonHandler(async () => {
    const input = await parseJsonBody(request, startSessionSchema);
    return startSession(input);
  });
}
