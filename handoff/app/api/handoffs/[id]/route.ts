import { getHandoffView, updateHandoffListing } from "@/lib/domain/handoffs";
import { ensureDemoListings } from "@/lib/domain/demo-listings";
import { toPublicOrder } from "@/lib/domain/order-view";
import { AppError } from "@/lib/http/errors";
import { jsonHandler } from "@/lib/http/handler";
import { parseJsonBody, updateHandoffSchema } from "@/lib/http/validation";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  return jsonHandler(async () => {
    await ensureDemoListings();
    const view = await getHandoffView(id);
    if (!view) throw new AppError("NOT_FOUND", "Handoff not found", 404);
    return {
      ...view,
      order: view.order ? toPublicOrder(view.order) : view.order,
    };
  });
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  return jsonHandler(async () => {
    const input = await parseJsonBody(request, updateHandoffSchema);
    const view = await updateHandoffListing(id, input);
    return {
      ...view,
      order: view.order ? toPublicOrder(view.order) : view.order,
    };
  });
}
