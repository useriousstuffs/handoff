import { getOrderView } from "@/lib/domain/orders";
import { toPublicOrder } from "@/lib/domain/order-view";
import { jsonHandler } from "@/lib/http/handler";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  return jsonHandler(async () => {
    const view = await getOrderView(id);
    return { ...view, order: toPublicOrder(view.order) };
  });
}
