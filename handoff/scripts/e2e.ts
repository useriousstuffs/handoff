import { promises as fs } from "node:fs";
import path from "node:path";
import { getHandoff } from "../lib/db/repo";
import { createHandoff } from "../lib/domain/handoffs";
import {
  cancelOrder,
  createOrder,
  expireOrder,
  payWithDemoWallet,
  releaseOrder,
} from "../lib/domain/orders";
import { isoAfterSeconds } from "../lib/utils/time";
import { startMockFiber } from "./mock-fiber";

process.env.DATA_DIR = "./.handoff-data/e2e";
process.env.DEMO_MODE = "true";
// The mock exercises the UDT branch of the rail; the script is deliberately fake.
process.env.DEMO_ASSET = "UDT";
process.env.UDT_TYPE_SCRIPT = JSON.stringify({
  code_hash: `0x${"0".repeat(64)}`,
  hash_type: "type",
  args: "0x",
});
process.env.FEE_BPS = "100";

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

async function main(): Promise<void> {
  const dataDir = path.resolve(process.cwd(), process.env.DATA_DIR as string);
  await fs.rm(dataDir, { recursive: true, force: true });

  const mock = await startMockFiber();
  process.env.FIBER_RPC_URL = mock.escrowUrl;
  process.env.PAYER_RPC_URL = mock.payerUrl;

  try {
    const start = isoAfterSeconds(60 * 60);
    const end = isoAfterSeconds(3 * 60 * 60);

    const releaseHandoff = await createHandoff({
      title: "E2E release",
      description: "Release path",
      mode: "SALE",
      salePrice: "5",
      meetupStart: start,
      meetupEnd: end,
      location: "E2E Cafe",
    });
    const releaseOrderRecord = await createOrder(releaseHandoff.id, "Buyer A");
    assert(releaseOrderRecord.status === "AWAITING_PAYMENT", "order should await payment");

    const held = await payWithDemoWallet(releaseOrderRecord.id);
    assert(held.status === "HELD", `expected HELD, got ${held.status}`);

    const released = await releaseOrder(releaseOrderRecord.id);
    assert(released.status === "RELEASED", `expected RELEASED, got ${released.status}`);
    const sold = await getHandoff(releaseHandoff.id);
    assert(sold?.status === "SOLD", "handoff should be SOLD after release");
    process.stdout.write("✓ release path: AWAITING_PAYMENT → HELD → RELEASED\n");

    const cancelHandoff = await createHandoff({
      title: "E2E cancel",
      description: "Cancel path",
      mode: "SALE",
      salePrice: "3",
      meetupStart: start,
      meetupEnd: end,
      location: "E2E Cafe",
    });
    const cancelOrderRecord = await createOrder(cancelHandoff.id, "Buyer B");
    await payWithDemoWallet(cancelOrderRecord.id);
    const cancelled = await cancelOrder(cancelOrderRecord.id);
    assert(cancelled.status === "CANCELLED", `expected CANCELLED, got ${cancelled.status}`);
    const reopened = await getHandoff(cancelHandoff.id);
    assert(reopened?.status === "OPEN", "handoff should reopen after cancel");
    process.stdout.write("✓ cancel path: AWAITING_PAYMENT → HELD → CANCELLED\n");

    const expireHandoff = await createHandoff({
      title: "E2E expire",
      description: "Expire path",
      mode: "SALE",
      salePrice: "2",
      meetupStart: start,
      meetupEnd: end,
      location: "E2E Cafe",
    });
    const expireOrderRecord = await createOrder(expireHandoff.id, "Buyer C");
    const expired = await expireOrder(expireOrderRecord.id);
    assert(expired.status === "EXPIRED", `expected EXPIRED, got ${expired.status}`);
    const reopenedAfterExpiry = await getHandoff(expireHandoff.id);
    assert(reopenedAfterExpiry?.status === "OPEN", "handoff should reopen after expiry");
    process.stdout.write("✓ expiry path: AWAITING_PAYMENT → EXPIRED\n");

    process.stdout.write("E2E complete with mock Fiber\n");
  } finally {
    await mock.close();
  }
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.stack : String(error)}\n`);
  process.exitCode = 1;
});
