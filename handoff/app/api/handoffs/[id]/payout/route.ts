import { setPayoutInvoice } from "@/lib/domain/orders";
import { toPublicOrder } from "@/lib/domain/order-view";
import { jsonHandler } from "@/lib/http/handler";
import { parseJsonBody, setPayoutInvoiceSchema } from "@/lib/http/validation";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  return jsonHandler(async () => {
    const input = await parseJsonBody(request, setPayoutInvoiceSchema);
    const view = await setPayoutInvoice(id, input.payoutInvoice);
    return {
      ...view,
      order: view.order ? toPublicOrder(view.order) : view.order,
    };
  });
}
