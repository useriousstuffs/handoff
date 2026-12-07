import { createOrder } from "@/lib/domain/orders";
import { toPublicOrder } from "@/lib/domain/order-view";
import { jsonHandler } from "@/lib/http/handler";
import { createOrderSchema, parseJsonBody } from "@/lib/http/validation";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  return jsonHandler(async () => {
    const input = await parseJsonBody(request, createOrderSchema);
    const order = await createOrder(id, input.buyerLabel ?? "Demo buyer", input.buyerAddress);
    return toPublicOrder(order);
  });
}
