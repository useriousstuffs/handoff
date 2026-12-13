import {
  createOrderRecord,
  getActiveOrderForHandoff,
  getHandoff,
  getHandoffView,
  getOrder,
  listEventsForOrder,
  saveOrder,
  setHandoffStatus,
  setPayoutInvoice as setPayoutInvoiceRecord,
} from "@/lib/db/repo";
import type { Event, Order } from "@/lib/db/types";
import { getEnv, normalizeAsset } from "@/lib/env";
import {
  formatUnits,
  fromHexQuantity,
  parseUnits,
  randomPreimage,
  sha256Hex,
  toHexQuantity,
} from "@/lib/fiber/amounts";
import {
  getAssetConfig,
  getEscrowClient,
  getInvoiceCurrency,
  getPayerClient,
} from "@/lib/fiber";
import type {
  CkbScript,
  NewInvoiceParams,
  ParsedInvoice,
  PaymentStatus,
  SendPaymentParams,
} from "@/lib/fiber/types";
import { AppError, isInvoiceMissing, isPaymentSessionMissing } from "@/lib/http/errors";
import type { AssetSymbol } from "@/lib/types";
import { newId } from "@/lib/utils/ids";
import { logger } from "@/lib/utils/logger";
import { isPast, isoAfterSeconds } from "@/lib/utils/time";
import { transition } from "./state-machine";
import { sellerFee } from "./fees";

export const PAYMENT_WINDOW_SECONDS = 900;
export const HOLD_WINDOW_MS = 24 * 60 * 60 * 1000;

// Settlement is confirmed asynchronously, so give the node a moment to report
// `Paid` instead of persisting a stale `Received` on the receipt.
async function waitForInvoiceSettled(paymentHash: string, attempts = 10) {
  let invoice = await getEscrowClient().getInvoice(paymentHash);
  for (let i = 0; i < attempts && invoice.status !== "Paid"; i++) {
    await new Promise((resolve) => setTimeout(resolve, 500));
    invoice = await getEscrowClient().getInvoice(paymentHash);
  }
  return invoice;
}

function scriptFields(script: CkbScript | null): { udt_type_script?: CkbScript } {
  return script ? { udt_type_script: script } : {};
}

/**
 * A Fiber payment is single-asset from end to end: the invoice names one asset and
 * every channel on the path must carry that same asset (fiber.world docs: "Users
 * can transfer supported assets through payment channels and perform swaps when a
 * channel path with sufficient liquidity exists"; the invoice "contains the asset
 * type"). Handoff therefore pins one asset per deployment via `DEMO_ASSET`, and an
 * order must never be created for a listing stamped with a different asset: the
 * invoice would be issued in the configured asset while the listing advertises the
 * stored one.
 */
export function assertAssetMatchesConfig(
  handoffAsset: AssetSymbol,
  configAsset: AssetSymbol,
): void {
  // `RUSD` and `UDT` name the same rail: the token is identified by its type
  // script, not by the ticker, so legacy rows must not be rejected.
  if (normalizeAsset(handoffAsset) === normalizeAsset(configAsset)) return;
  throw new AppError(
    "CONFLICT",
    `This listing is priced in ${handoffAsset}, but this deployment settles ${configAsset}.`,
    409,
    { handoffAsset, configAsset },
  );
}

export async function createOrder(
  handoffId: string,
  buyerLabel: string,
  buyerAddress?: string,
): Promise<Order> {
  const handoff = await getHandoff(handoffId);
  if (!handoff) throw new AppError("NOT_FOUND", "Handoff not found", 404);
  if (handoff.status !== "OPEN") {
    throw new AppError("CONFLICT", "This handoff is already reserved", 409);
  }

  const env = getEnv();
  const asset = getAssetConfig();
  // Fail before touching the node: a mismatched listing must not mint an invoice.
  assertAssetMatchesConfig(handoff.asset, asset.rail);

  const mode = handoff.mode ?? "BOTH";
  if (mode === "RENT" || !handoff.price) {
    throw new AppError(
      "CONFLICT",
      "This listing is for rent only — lock it with the meter instead of escrow.",
      409,
    );
  }

  const currency = await getInvoiceCurrency();
  const amount = parseUnits(handoff.price, asset.decimals);
  if (amount <= 0n) throw new AppError("VALIDATION_ERROR", "Price must be greater than zero", 400);

  const fee = sellerFee(amount, env.feeBps);
  const preimage = randomPreimage();
  const paymentHash = sha256Hex(preimage);

  const invoiceParams: NewInvoiceParams = {
    amount: toHexQuantity(amount),
    currency,
    description: `Handoff: ${handoff.title}`,
    payment_hash: paymentHash,
    hash_algorithm: "sha256",
    // `expiry` in seconds, `final_expiry_delta` in milliseconds; bounds are
    // documented at buildPaymentParams below.
    expiry: toHexQuantity(BigInt(PAYMENT_WINDOW_SECONDS)),
    final_expiry_delta: toHexQuantity(BigInt(HOLD_WINDOW_MS)),
    allow_trampoline_routing: true,
    ...scriptFields(asset.udtTypeScript),
  };

  const invoice = await getEscrowClient().newInvoice(invoiceParams);

  const order: Order = {
    id: newId("ord"),
    handoffId: handoff.id,
    buyerLabel: buyerLabel.trim() || "Demo buyer",
    ...(buyerAddress ? { buyerAddress } : {}),
    status: "AWAITING_PAYMENT",
    amount: formatUnits(amount, asset.decimals, asset.decimals),
    fee: formatUnits(fee, asset.decimals, asset.decimals),
    feeBps: env.feeBps,
    asset: asset.rail,
    invoiceAddress: invoice.invoice_address,
    paymentHash,
    preimage,
    // Carry the seller's payout destination from the listing onto the order, so a
    // payout set before the buyer locked still pays out at release.
    ...(handoff.payoutInvoice ? { payoutInvoice: handoff.payoutInvoice } : {}),
    createdAt: new Date().toISOString(),
    expiresAt: isoAfterSeconds(PAYMENT_WINDOW_SECONDS),
  };

  try {
    return await createOrderRecord(order);
  } catch (error) {
    await getEscrowClient()
      .cancelInvoice(paymentHash)
      .catch(() => undefined);
    throw error;
  }
}

/**
 * Payment status lives on the node that owns the payment session. The merchant
 * node has no sender session for an incoming hold (`Payment session not found`),
 * so when the demo payer is enabled we read the sender side for display.
 */
async function readPaymentStatus(
  paymentHash: string,
  options: { includePayer: boolean },
): Promise<PaymentStatus | null> {
  try {
    return (await getEscrowClient().getPayment(paymentHash)).status;
  } catch (error) {
    if (!isPaymentSessionMissing(error)) throw error;
  }

  if (!options.includePayer) return null;

  try {
    return (await getPayerClient().getPayment(paymentHash)).status;
  } catch (error) {
    if (isPaymentSessionMissing(error)) return null;
    throw error;
  }
}

export async function refreshOrder(orderId: string): Promise<Order> {
  const order = await getOrder(orderId);
  if (!order) throw new AppError("NOT_FOUND", "Order not found", 404);
  if (order.status !== "AWAITING_PAYMENT" && order.status !== "HELD") return order;

  const escrow = getEscrowClient();
  const invoice = await escrow.getInvoice(order.paymentHash);
  const paymentStatus =
    (await readPaymentStatus(order.paymentHash, { includePayer: getEnv().demoPayer })) ??
    "Created";

  const next = transition(order, {
    type: "PAYMENT_DETECTED",
    paymentStatus,
    invoiceStatus: invoice.status,
  });

  const changed =
    next.status !== order.status ||
    next.paymentStatus !== order.paymentStatus ||
    next.invoiceStatus !== order.invoiceStatus ||
    next.heldAt !== order.heldAt;

  if (changed) {
    const saved = await saveOrder(next, {
      handoffId: next.handoffId,
      orderId: next.id,
      type: "order.payment_detected",
      message: `Payment ${next.paymentStatus ?? "unknown"}; invoice ${next.invoiceStatus ?? "unknown"}`,
    });
    if (next.status === "EXPIRED") await setHandoffStatus(next.handoffId, "OPEN");
    return saved;
  }

  if (next.status === "AWAITING_PAYMENT" && isPast(order.expiresAt)) {
    return expireOrder(order.id, "The payment window closed before the funds were locked.");
  }

  return order;
}

export async function releaseOrder(orderId: string): Promise<Order> {
  const order = await getOrder(orderId);
  if (!order) throw new AppError("NOT_FOUND", "Order not found", 404);
  if (order.status === "RELEASED") return order;
  if (order.status !== "HELD") {
    throw new AppError("CONFLICT", "Only a held order can be released", 409);
  }

  await getEscrowClient().settleInvoice(order.paymentHash, order.preimage);
  const settled = await waitForInvoiceSettled(order.paymentHash);
  // A paid hold means the HTLC was delivered, so the sender's payment resolved as
  // Success. This is derived from the invoice state, not guessed: `settle_invoice`
  // cannot succeed on an invoice that never received funds.
  const paymentStatus: PaymentStatus = "Success";
  const released: Order = {
    ...transition(order, { type: "RELEASE" }),
    invoiceStatus: settled.status,
    paymentStatus,
  };
  const saved = await saveOrder(released, {
    handoffId: released.handoffId,
    orderId: released.id,
    type: "order.released",
    message: `Released ${released.amount} ${released.asset} to the seller`,
  });
  await setHandoffStatus(released.handoffId, "SOLD");
  return paySeller(saved);
}

/**
 * Invoice windows, both sourced from FNN 0.10.1 rather than guessed:
 *
 * - `expiry` is in **seconds** (`fiber-json-types/src/invoice.rs`: "The expiry time of
 *   the invoice, in seconds").
 * - `final_expiry_delta` is in **milliseconds**. The RPC validates it against
 *   `MIN_TLC_EXPIRY_DELTA` (= 1 commitment epoch x 4h x 2/3 = 9,600,000 ms) and
 *   `MAX_PAYMENT_TLC_EXPIRY_LIMIT` (14 days), see `fiber-lib/src/rpc/invoice.rs:242-252`.
 *   Note the struct doc comment says "Minimal value is 16 hours"; the code that
 *   actually rejects the request uses 9,600,000 ms. 24h satisfies both readings.
 *
 * `send_payment` fee/timeout are explicit: FNN defaults to `max_fee_rate` 5 per
 * thousand (0.5%) and no timeout, which is opaque for a demo. `max_fee_amount`
 * is in shannons (or UDT base units) and `timeout` in seconds.
 */
function buildPaymentParams(invoice: string, order: Order): SendPaymentParams {
  const env = getEnv();
  const asset = getAssetConfig();
  const amount = parseUnits(order.amount, asset.decimals);
  const maxFee = (amount * BigInt(env.payerMaxFeeBps)) / 10_000n;

  const params: SendPaymentParams = {
    invoice,
    max_fee_amount: toHexQuantity(maxFee > 0n ? maxFee : 1n),
    timeout: toHexQuantity(BigInt(env.paymentTimeoutSeconds)),
  };
  if (asset.udtTypeScript) params.udt_type_script = asset.udtTypeScript;
  return params;
}

/**
 * Payout invoices are validated before they are stored and again before release pays
 * them, so a seller cannot receive more than the net amount and the escrow node cannot
 * be pointed at an invoice in the wrong asset.
 *
 * A parsed `CkbInvoice` exposes `currency`, an optional `amount`, and `data.attrs`
 * (fiber-json-types/src/invoice.rs). A UDT invoice shows up as a `udt_script`
 * attribute; there is no typed `udt_type_script` field to compare against.
 */
function hasUdtAttribute(invoice: ParsedInvoice): boolean {
  return (invoice.data?.attrs ?? []).some(
    (attr) => attr !== null && typeof attr === "object" && "udt_script" in attr,
  );
}

async function assertPayoutInvoice(invoice: string, expectedNet: bigint): Promise<void> {
  const asset = getAssetConfig();
  const money = (value: bigint) => `${formatUnits(value, asset.decimals, asset.decimals)} ${asset.symbol}`;

  let parsed: ParsedInvoice;
  try {
    parsed = (await getEscrowClient().parseInvoice(invoice)).invoice;
  } catch (error) {
    throw new AppError(
      "VALIDATION_ERROR",
      `The Fiber node could not parse that invoice: ${error instanceof Error ? error.message : String(error)}`,
      400,
    );
  }

  const currency = await getInvoiceCurrency();
  if (parsed.currency !== currency) {
    throw new AppError(
      "VALIDATION_ERROR",
      `Payout invoice must be a ${currency} invoice; it is ${parsed.currency}.`,
      400,
    );
  }

  const carriesUdt = hasUdtAttribute(parsed);
  if (asset.udtTypeScript ? !carriesUdt : carriesUdt) {
    // The parsed attribute is not typed, so this checks that a UDT invoice is a UDT
    // invoice — not that its script equals UDT_TYPE_SCRIPT. A different UDT cannot be
    // paid by mistake: `send_payment` carries the configured type script, so FNN
    // rejects the mismatch and `paySeller` records the failure instead of paying.
    throw new AppError(
      "VALIDATION_ERROR",
      asset.udtTypeScript
        ? `Payout invoice must be a ${asset.symbol} invoice; this one carries no UDT type script.`
        : "Payout invoice must be a CKB invoice, not a UDT one.",
      400,
    );
  }

  if (!parsed.amount) {
    throw new AppError(
      "VALIDATION_ERROR",
      `Payout invoice must specify the amount: ${money(expectedNet)}.`,
      400,
    );
  }

  const amount = fromHexQuantity(parsed.amount);
  if (amount !== expectedNet) {
    throw new AppError(
      "VALIDATION_ERROR",
      `Payout invoice must be exactly ${money(expectedNet)} (the amount minus the seller fee); it says ${money(amount)}.`,
      400,
    );
  }
}

/** The seller's share of an order or a listing price. */
function netFor(amount: string, fee: string): bigint {
  return parseUnits(amount) - parseUnits(fee);
}

export async function setPayoutInvoice(
  handoffId: string,
  payoutInvoice: string,
): Promise<NonNullable<Awaited<ReturnType<typeof getHandoffView>>>> {
  const handoff = await getHandoff(handoffId);
  if (!handoff) throw new AppError("NOT_FOUND", "Handoff not found", 404);
  if (handoff.status === "CANCELLED") {
    throw new AppError("CONFLICT", "This handoff is cancelled", 409);
  }
  assertAssetMatchesConfig(handoff.asset, getAssetConfig().rail);

  const active = await getActiveOrderForHandoff(handoffId);
  if (!active && !handoff.price) {
    throw new AppError(
      "CONFLICT",
      "Rent-only listings pay the owner per unit; there is no escrow payout to set.",
      409,
    );
  }
  const expectedNet = active
    ? netFor(active.amount, active.fee)
    : parseUnits(handoff.price!) - sellerFee(parseUnits(handoff.price!), getEnv().feeBps);

  await assertPayoutInvoice(payoutInvoice, expectedNet);
  await setPayoutInvoiceRecord(handoffId, payoutInvoice);

  const view = await getHandoffView(handoffId);
  if (!view) throw new AppError("NOT_FOUND", "Handoff not found", 404);
  return view;
}

async function paySeller(order: Order): Promise<Order> {
  // No payout invoice means the seller keeps the balance in the node; that is a valid
  // state, not an error, and the receipt says so.
  if (!order.payoutInvoice) return order;

  // Re-validate before moving money: the invoice amount is what Fiber will pay.
  try {
    await assertPayoutInvoice(order.payoutInvoice, netFor(order.amount, order.fee));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    logger.warn("order.payout_rejected", { orderId: order.id, message });
    return saveOrder(
      { ...order, lastError: `Payout not sent: ${message}` },
      {
        handoffId: order.handoffId,
        orderId: order.id,
        type: "order.payout_failed",
        message: message,
      },
    );
  }

  try {
    let payment = await getEscrowClient().sendPayment(
      buildPaymentParams(order.payoutInvoice, order),
    );
    // Settlement is asynchronous; poll briefly so the receipt records the real status
    // instead of a stale Inflight.
    for (let attempt = 0; attempt < 10 && payment.status === "Inflight"; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 700));
      payment = await getEscrowClient().getPayment(payment.payment_hash);
    }

    const failed = payment.status === "Failed";
    return await saveOrder(
      {
        ...order,
        payoutPaymentHash: payment.payment_hash,
        ...(failed
          ? { lastError: payment.failed_error ?? "Payout failed after release" }
          : {}),
      },
      {
        handoffId: order.handoffId,
        orderId: order.id,
        type: failed ? "order.payout_failed" : "order.payout_sent",
        message: failed ? "Seller payout failed" : `Seller payout: ${payment.status}`,
      },
    );
  } catch (error) {
    logger.error("order.payout_failed", {
      orderId: order.id,
      message: error instanceof Error ? error.message : String(error),
    });
    return saveOrder(
      {
        ...order,
        lastError: "Payout pending: the seller invoice could not be paid yet.",
      },
      {
        handoffId: order.handoffId,
        orderId: order.id,
        type: "order.payout_pending",
        message: "Seller payout pending",
      },
    );
  }
}

export async function cancelOrder(orderId: string): Promise<Order> {
  const order = await getOrder(orderId);
  if (!order) throw new AppError("NOT_FOUND", "Order not found", 404);
  if (order.status === "CANCELLED") return order;
  if (order.status !== "AWAITING_PAYMENT" && order.status !== "HELD") {
    throw new AppError("CONFLICT", "This order can no longer be cancelled", 409);
  }

  const cancelledInvoice = await getEscrowClient().cancelInvoice(order.paymentHash);
  // Cancelling a held invoice fails the payer session, but not instantly: poll briefly so
  // the receipt records the resolved status instead of a stale Inflight.
  let paymentStatus = await readPaymentStatus(order.paymentHash, {
    includePayer: getEnv().demoPayer,
  }).catch(() => null);
  for (let attempt = 0; attempt < 8 && paymentStatus === "Inflight"; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 500));
    paymentStatus = await readPaymentStatus(order.paymentHash, {
      includePayer: getEnv().demoPayer,
    }).catch(() => null);
  }
  const cancelled: Order = {
    ...transition(order, { type: "CANCEL" }),
    invoiceStatus: cancelledInvoice.status,
    ...(paymentStatus ? { paymentStatus } : {}),
  };
  const wasHeld = order.status === "HELD";
  const saved = await saveOrder(cancelled, {
    handoffId: cancelled.handoffId,
    orderId: cancelled.id,
    type: "order.cancelled",
    // Cancelling before payment closes an unpaid invoice; only a held order returns funds.
    message: wasHeld
      ? "Funds released back to the buyer"
      : "Hold invoice cancelled; nothing had been locked",
  });
  await setHandoffStatus(cancelled.handoffId, "OPEN");
  return saved;
}

export async function expireOrder(
  orderId: string,
  reason = "The payment window closed.",
): Promise<Order> {
  const order = await getOrder(orderId);
  if (!order) throw new AppError("NOT_FOUND", "Order not found", 404);
  if (order.status === "EXPIRED") return order;
  if (order.status !== "AWAITING_PAYMENT") {
    throw new AppError("CONFLICT", "Only an unpaid order can expire", 409);
  }

  // The node is the source of truth. Never mark an order EXPIRED while its
  // invoice is still payable, or a buyer could lock funds with no live order.
  const escrow = getEscrowClient();
  let beforeStatus: string | null = null;
  let invoiceGone = false;
  try {
    beforeStatus = (await escrow.getInvoice(order.paymentHash)).status;
  } catch (error) {
    if (!isInvoiceMissing(error)) throw error;
    // The rail has no record of this invoice (a demo instance recycled since the
    // lock). Nothing can ever settle it, so the order must close locally.
    invoiceGone = true;
  }

  if (!invoiceGone && (beforeStatus === "Received" || beforeStatus === "Paid")) {
    // Raced with a payment: the funds are locked, so this order is HELD.
    return refreshOrder(order.id);
  }

  const after = invoiceGone
    ? { status: "Expired" as const }
    : beforeStatus === "Open" || beforeStatus === "Expired"
      ? await escrow.cancelInvoice(order.paymentHash).catch(() => ({ status: beforeStatus }))
      : { status: beforeStatus };

  if (after.status !== "Expired" && after.status !== "Cancelled") {
    throw new AppError(
      "CONFLICT",
      "This payment request is still payable; refresh instead of expiring it.",
      409,
    );
  }

  const expired: Order = {
    ...transition(order, { type: "EXPIRE", reason }),
    invoiceStatus: after.status,
  };
  const saved = await saveOrder(expired, {
    handoffId: expired.handoffId,
    orderId: expired.id,
    type: "order.expired",
    message: reason,
  });
  await setHandoffStatus(expired.handoffId, "OPEN");
  return saved;
}

export async function payWithDemoWallet(orderId: string): Promise<Order> {
  const order = await getOrder(orderId);
  if (!order) throw new AppError("NOT_FOUND", "Order not found", 404);
  const env = getEnv();
  if (!env.demoPayer) {
    throw new AppError("CONFLICT", "The demo payer is disabled for this deployment", 403);
  }
  if (order.status !== "AWAITING_PAYMENT") {
    throw new AppError("CONFLICT", "This order is not awaiting payment", 409);
  }

  await getPayerClient().sendPayment(buildPaymentParams(order.invoiceAddress, order));
  return refreshOrder(order.id);
}

export async function getOrderView(
  orderId: string,
): Promise<{ order: Order; events: Event[] }> {
  const order = await getOrder(orderId);
  if (!order) throw new AppError("NOT_FOUND", "Order not found", 404);
  return { order, events: await listEventsForOrder(orderId) };
}

