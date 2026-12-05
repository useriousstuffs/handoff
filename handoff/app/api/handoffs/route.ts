import { createHandoff, listHandoffs } from "@/lib/domain/handoffs";
import { ensureDemoListings } from "@/lib/domain/demo-listings";
import { jsonHandler } from "@/lib/http/handler";
import { createHandoffSchema, parseJsonBody } from "@/lib/http/validation";

export const dynamic = "force-dynamic";

export async function GET() {
  return jsonHandler(async () => {
    await ensureDemoListings();
    return { handoffs: await listHandoffs() };
  });
}

export async function POST(request: Request) {
  return jsonHandler(async () => {
    const input = await parseJsonBody(request, createHandoffSchema);
    return createHandoff(input);
  });
}
