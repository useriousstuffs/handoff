export type HandoffStatus = 'OPEN' | 'RESERVED' | 'SOLD' | 'CANCELLED';

export type OrderStatus =
  | 'AWAITING_PAYMENT'
  | 'HELD'
  | 'RELEASED'
  | 'CANCELLED'
  | 'EXPIRED';

export type InvoiceStatus =
  | 'None'
  | 'Open'
  | 'Received'
  | 'Paid'
  | 'Cancelled'
  | 'Expired';

export type PaymentStatus =
  | 'None'
  | 'Created'
  | 'Inflight'
  | 'Success'
  | 'Failed';

export type SemanticTone = 'amber' | 'mint' | 'blue' | 'neutral' | 'red';

export type ErrorScenario =
  | 'NONE'
  | 'RAIL_OFFLINE'
  | 'SERVICE_OFFLINE'
  | 'LISTING_UNAVAILABLE'
  | 'INSUFFICIENT_LIQUIDITY'
  | 'PAYMENT_FAILED'
  | 'EXPIRED_WHILE_POLLING'
  | 'RELEASE_FAILED'
  | 'CANCEL_FALLBACK'
  | 'PAYOUT_PENDING'
  | 'COPY_FAILED';

export interface EscrowOrder {
  id: string;
  handoffId: string;
  /** Buyer's CKB address when they connected a wallet (identity only). */
  buyerAddress?: string | null;
  status: OrderStatus;
  invoiceStatus: InvoiceStatus;
  paymentStatus: PaymentStatus;
  invoice: string;
  paymentHash: string;
  amountRusd: string;
  sellerFeeRusd: string;
  netToSellerRusd: string;
  createdAt: string;
  expiresAt: string;
  heldAt: string | null;
  settledAt: string | null;
  cancelledAt: string | null;
  /** Seller's payout invoice and the payment that paid it (set by the API). */
  payoutInvoice?: string;
  payoutPaymentHash?: string;
  /** Last server-side message for a failed action, shown verbatim when it is specific. */
  errorMessage?: string;
  isSyncing?: boolean;
  errorScenario?: ErrorScenario;
}

export interface HandoffItem {
  id: string;
  title: string;
  description: string;
  /** Sale price; on a rent-only listing this mirrors the per-unit price for display. */
  priceRusd: string;
  /** Per-unit rental price, when the listing can be rented. */
  rentPriceRusd?: string;
  /** Which flows the listing supports. Missing means BOTH (legacy rows). */
  mode?: 'SALE' | 'RENT' | 'BOTH';
  meetupPlace: string;
  meetupStartsAt: string;
  meetupEndsAt: string;
  status: HandoffStatus;
  sellerAlias: string;
  imageUrl?: string;
  images?: string[];
  payoutInvoice?: string;
  createdAt: string;
  order: EscrowOrder | null;
}

export interface FeeBreakdown {
  valid: boolean;
  amountUnits: bigint;
  feeUnits: bigint;
  netUnits: bigint;
  amountFormatted: string;
  feeFormatted: string;
  netFormatted: string;
}

/**
 * Ticker shown next to amounts. Defaults to RUSD (the design's asset) and is
 * switched to the runtime asset from /api/fiber/status (CKB on the demo rail).
 */
let assetLabel = 'CKB';

/**
 * Amount ticks come from deployment config, so the label must accept whatever
 * ticker the server reports (CKB, cWBTC, RUSD, …) instead of guessing.
 */
export function setAssetLabel(label: string): void {
  const value = label.trim();
  assetLabel = value === '' ? 'CKB' : value.toUpperCase() === 'CKB' ? 'CKB' : value;
}

export function getAssetLabel(): string {
  return assetLabel;
}

// Hold window in hours, hydrated from the server's final_expiry_delta. Kept beside the
// asset label so demo copy cannot drift from the configured invoice window.
let holdWindowHours = 24;

export function setHoldWindowHours(hours: number): void {
  holdWindowHours = Number.isFinite(hours) && hours > 0 ? hours : 24;
}

export function getHoldWindowHours(): number {
  return holdWindowHours;
}

// Seller fee in basis points, hydrated from the server so the receipt and the seller
// desk never claim "1%" while FEE_BPS charges something else.
let feeBps = 100;

export function setFeeBps(bps: number): void {
  feeBps = Number.isFinite(bps) && bps >= 0 ? Math.round(bps) : 100;
}

export function getFeeBps(): number {
  return feeBps;
}

/** `1%`, `0.5%`, `2.5%` for the current deployment fee. */
export function feePercentLabel(bps: number = feeBps): string {
  const percent = bps / 100;
  return `${Number.isInteger(percent) ? percent.toFixed(0) : percent}%`;
}

const SCALE = 100_000_000n; // 8 decimal places (down to 0.00000001 of the asset)

export function parseRusdToUnits(input: string): bigint | null {
  const cleaned = input.replace(/,/g, '').trim();
  if (!/^\d+(\.\d{1,8})?$/.test(cleaned)) {
    return null;
  }
  const [wholePart = '0', fracPart = ''] = cleaned.split('.');
  const paddedFrac = (fracPart + '00000000').slice(0, 8);
  try {
    return BigInt(wholePart) * SCALE + BigInt(paddedFrac);
  } catch {
    return null;
  }
}

export function formatUnitsToRusd(units: bigint): string {
  const negative = units < 0n;
  const abs = negative ? -units : units;
  const whole = abs / SCALE;
  const frac = abs % SCALE;

  const wholeStr = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  if (frac === 0n) {
    return `${negative ? '-' : ''}${wholeStr}`;
  }

  const fracPadded = frac.toString().padStart(8, '0');
  const trimmed = fracPadded.replace(/0+$/, '');
  // Show at least 2 decimal places when fractional and >= 0.01
  const displayFrac =
    trimmed.length === 1 && frac >= 1_000_000n ? `${trimmed}0` : trimmed;
  return `${negative ? '-' : ''}${wholeStr}.${displayFrac}`;
}

/**
 * Computes the seller fee in base units, rounded half-up to the nearest unit.
 * The backend applies the same formula (`lib/domain/fees.ts`) with the deployment's
 * FEE_BPS, so the receipt and the stored order always agree. Pass `bps` only in tests.
 */
export function calculateFeeBreakdown(priceInput: string, bps: number = feeBps): FeeBreakdown {
  const units = parseRusdToUnits(priceInput);
  if (units === null || units <= 0n) {
    return {
      valid: false,
      amountUnits: 0n,
      feeUnits: 0n,
      netUnits: 0n,
      amountFormatted: '0',
      feeFormatted: '0',
      netFormatted: '0',
    };
  }

  // Same expression as lib/domain/fees.ts: (amount * bps + 5000) / 10000, half-up.
  const feeUnits = (units * BigInt(Math.max(0, Math.round(bps))) + 5_000n) / 10_000n;
  const netUnits = units - feeUnits;

  return {
    valid: true,
    amountUnits: units,
    feeUnits,
    netUnits,
    amountFormatted: formatUnitsToRusd(units),
    feeFormatted: formatUnitsToRusd(feeUnits),
    netFormatted: formatUnitsToRusd(netUnits),
  };
}

export function formatUtcDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return 'Invalid time';
  }
  const months = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
  ];
  const month = months[date.getUTCMonth()];
  const day = date.getUTCDate();
  const hours24 = date.getUTCHours();
  const minutes = date.getUTCMinutes().toString().padStart(2, '0');
  const period = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${month} ${day}, ${hours12}:${minutes} ${period} UTC`;
}

export function formatMeetupWindow(startIso: string, endIso: string): string {
  const start = new Date(startIso);
  const end = new Date(endIso);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return 'Window unavailable';
  }
  const sameDay =
    start.getUTCFullYear() === end.getUTCFullYear() &&
    start.getUTCMonth() === end.getUTCMonth() &&
    start.getUTCDate() === end.getUTCDate();

  if (sameDay) {
    const startStr = formatUtcDateTime(startIso).replace(' UTC', '');
    const endHours24 = end.getUTCHours();
    const endMinutes = end.getUTCMinutes().toString().padStart(2, '0');
    const endPeriod = endHours24 >= 12 ? 'PM' : 'AM';
    const endHours12 = endHours24 % 12 === 0 ? 12 : endHours24 % 12;
    return `${startStr} – ${endHours12}:${endMinutes} ${endPeriod} UTC`;
  }
  return `${formatUtcDateTime(startIso)} – ${formatUtcDateTime(endIso)}`;
}

export function isMeetupInPast(endIso: string, nowMs = Date.now()): boolean {
  const endMs = new Date(endIso).getTime();
  if (Number.isNaN(endMs)) return false;
  return endMs < nowMs;
}

export interface HandoffValidationResult {
  valid: boolean;
  errors: {
    title?: string;
    priceRusd?: string;
    rentPriceRusd?: string;
    meetupPlace?: string;
    meetupStartsAt?: string;
    meetupEndsAt?: string;
    description?: string;
  };
  warnings: {
    pastMeetup?: string;
  };
}

export type ListingMode = 'SALE' | 'RENT' | 'BOTH';

/** Legacy listings predate modes and support both flows. */
export function listingMode(item: Pick<HandoffItem, 'mode'>): ListingMode {
  return item.mode ?? 'BOTH';
}

export function canSell(item: Pick<HandoffItem, 'mode'>): boolean {
  const mode = listingMode(item);
  return mode === 'SALE' || mode === 'BOTH';
}

export function canRent(item: Pick<HandoffItem, 'mode'>): boolean {
  const mode = listingMode(item);
  return mode === 'RENT' || mode === 'BOTH';
}

export function validateHandoffDraft(
  draft: {
    title: string;
    /** Sale price. Required for SALE and BOTH; ignored for RENT. */
    priceRusd: string;
    /** Per-unit rental price. Required for RENT and BOTH. */
    rentPriceRusd?: string;
    /** Defaults to SALE so callers that predate modes keep working. */
    mode?: ListingMode;
    meetupPlace: string;
    meetupStartsAt: string;
    meetupEndsAt: string;
    description: string;
  },
  nowMs = Date.now()
): HandoffValidationResult {
  const errors: HandoffValidationResult['errors'] = {};
  const warnings: HandoffValidationResult['warnings'] = {};
  const mode: ListingMode = draft.mode ?? 'SALE';
  const sells = mode === 'SALE' || mode === 'BOTH';
  const rents = mode === 'RENT' || mode === 'BOTH';

  const title = draft.title.trim();
  if (!title) {
    errors.title = 'Enter the item name buyers will inspect.';
  } else if (title.length > 120) {
    errors.title = 'Keep the item title under 120 characters.';
  }

  if (sells) {
    const units = parseRusdToUnits(draft.priceRusd);
    if (units === null || units <= 0n) {
      errors.priceRusd = `Enter a valid ${assetLabel} amount greater than 0.`;
    } else if (units > 1_000_000n * SCALE) {
      errors.priceRusd = `Testnet handoffs are capped at 1,000,000 ${assetLabel}.`;
    }
  }

  if (rents) {
    const rentUnits = parseRusdToUnits(draft.rentPriceRusd ?? '');
    if (rentUnits === null || rentUnits <= 0n) {
      errors.rentPriceRusd = `Enter a valid ${assetLabel} price per unit greater than 0.`;
    } else if (rentUnits > 1_000_000n * SCALE) {
      errors.rentPriceRusd = `Testnet rentals are capped at 1,000,000 ${assetLabel} per unit.`;
    }
  }

  if (!draft.meetupPlace.trim()) {
    errors.meetupPlace = 'Add a public meetup location.';
  } else if (draft.meetupPlace.trim().length > 140) {
    errors.meetupPlace = 'Keep meetup location under 140 characters.';
  }

  const startMs = new Date(draft.meetupStartsAt).getTime();
  const endMs = new Date(draft.meetupEndsAt).getTime();
  if (!draft.meetupStartsAt || Number.isNaN(startMs)) {
    errors.meetupStartsAt = 'Choose a start time.';
  }
  if (!draft.meetupEndsAt || Number.isNaN(endMs)) {
    errors.meetupEndsAt = 'Choose an end time.';
  }
  if (!Number.isNaN(startMs) && !Number.isNaN(endMs) && endMs <= startMs) {
    errors.meetupEndsAt = 'End time must be after start time.';
  }

  if (draft.description.length > 600) {
    errors.description = 'Description must be 600 characters or fewer.';
  }

  if (!Number.isNaN(endMs) && endMs < nowMs) {
    warnings.pastMeetup =
      'This meetup window is already in the past. Buyers will see an expired-window warning.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    warnings,
  };
}

export interface ProofReceiptStep {
  label: string;
  state: 'complete' | 'active' | 'pending' | 'failed';
  detail: string;
}

export interface StatePresentation {
  tone: SemanticTone;
  handoffBadge: string;
  orderHeadline: string;
  buyerSummary: string;
  sellerSummary: string;
  primaryActionLabel: string | null;
  secondaryActionLabel: string | null;
  recoveryActionLabel: string | null;
  safetyNote: string;
  progressStep: 0 | 1 | 2 | 3; // 0=not started, 1=locked, 2=inspected, 3=released
  technicalPairLabel: string;
  proofSteps: ProofReceiptStep[];
}

export function getStatePresentation(
  handoffStatus: HandoffStatus,
  order: EscrowOrder | null,
  amountFormatted: string,
  errorScenario: ErrorScenario = 'NONE',
  demoMode = true
): StatePresentation {
  // Error / edge-case overrides take priority with explicit recovery paths
  if (errorScenario === 'RAIL_OFFLINE') {
    return {
      tone: 'red',
      handoffBadge: handoffStatus === 'RESERVED' ? 'Reserved' : 'Open',
      orderHeadline: 'The payment rail is unavailable right now.',
      buyerSummary:
        'Your funds have not moved. The Fiber escrow node did not respond to the status check.',
      sellerSummary:
        'Escrow status check timed out. No settlement has occurred.',
      primaryActionLabel: 'Retry connection',
      secondaryActionLabel: order ? 'Refresh status' : null,
      recoveryActionLabel: 'Create a new hold',
      safetyNote: 'Last known state is preserved. Nothing was sent or lost.',
      progressStep: order?.status === 'HELD' ? 2 : 1,
      technicalPairLabel: order
        ? `Invoice: ${order.invoiceStatus} · Payment: ${order.paymentStatus}`
        : 'Node: Unreachable',
      proofSteps: [
        { label: 'Payment request', state: 'complete', detail: 'Hold invoice generated' },
        { label: 'Funds received', state: order?.status === 'HELD' ? 'complete' : 'active', detail: 'Waiting on node confirmation' },
        { label: 'Payment in flight', state: 'failed', detail: 'Escrow rail unreachable' },
        { label: 'Settlement released', state: 'pending', detail: 'Paused until rail recovers' },
      ],
    };
  }

  if (errorScenario === 'SERVICE_OFFLINE') {
    return {
      tone: 'red',
      handoffBadge: handoffStatus === 'RESERVED' ? 'Reserved' : 'Open',
      orderHeadline: 'The Handoff service did not answer.',
      buyerSummary:
        'Nothing was sent and your funds have not moved. The app itself did not respond, so this says nothing about the Fiber node.',
      sellerSummary:
        'The status check never reached the app. No settlement has occurred and the last known state is kept.',
      primaryActionLabel: 'Try again',
      secondaryActionLabel: null,
      recoveryActionLabel: null,
      safetyNote: 'Last known state is preserved. Nothing was sent or lost.',
      progressStep: order?.status === 'HELD' ? 2 : 1,
      technicalPairLabel: 'App: Unreachable',
      proofSteps: [
        { label: 'Payment request', state: 'pending', detail: 'Unknown until the app answers' },
        { label: 'Funds received', state: 'pending', detail: 'Not confirmed' },
        { label: 'Payment in flight', state: 'pending', detail: 'Not confirmed' },
        { label: 'Settlement released', state: 'pending', detail: 'Not confirmed' },
      ],
    };
  }

  if (errorScenario === 'LISTING_UNAVAILABLE') {
    return {
      tone: 'amber',
      handoffBadge: handoffStatus === 'RESERVED' ? 'Reserved' : 'Open',
      orderHeadline: 'That action is not available for this listing.',
      buyerSummary:
        order?.errorMessage ??
        'The listing changed state before the request completed. Refresh to see its current terms.',
      sellerSummary:
        order?.errorMessage ??
        'The listing is not in a state that allows that action right now.',
      primaryActionLabel: 'Refresh listing',
      secondaryActionLabel: null,
      recoveryActionLabel: null,
      safetyNote: 'No payment was created and no funds moved.',
      progressStep: order?.status === 'HELD' ? 2 : 1,
      technicalPairLabel: 'Listing: Not available',
      proofSteps: [
        { label: 'Payment request', state: 'pending', detail: 'Not created' },
        { label: 'Funds received', state: 'pending', detail: 'Nothing locked' },
        { label: 'Payment in flight', state: 'pending', detail: 'Nothing in flight' },
        { label: 'Settlement released', state: 'pending', detail: 'Nothing settled' },
      ],
    };
  }

  if (errorScenario === 'INSUFFICIENT_LIQUIDITY') {
    return {
      tone: 'red',
      handoffBadge: 'Open',
      orderHeadline: 'Not enough liquidity to lock funds right now.',
      buyerSummary:
        `The demo channel cannot route ${amountFormatted} ${assetLabel} for a ${holdWindowHours}h hold right now.`,
      sellerSummary: 'Buyer attempted to lock funds, but channel liquidity was insufficient.',
      primaryActionLabel: 'Retry hold',
      secondaryActionLabel: 'Copy invoice for external wallet',
      recoveryActionLabel: 'Create a new hold',
      safetyNote: 'No funds were deducted from your wallet.',
      progressStep: 1,
      technicalPairLabel: 'Invoice: Open · Payment: Failed',
      proofSteps: [
        { label: 'Payment request', state: 'complete', detail: 'Hold invoice ready' },
        { label: 'Funds received', state: 'failed', detail: 'Insufficient channel liquidity' },
        { label: 'Payment in flight', state: 'pending', detail: 'Not routed' },
        { label: 'Settlement released', state: 'pending', detail: 'Not settled' },
      ],
    };
  }

  if (errorScenario === 'RELEASE_FAILED') {
    return {
      tone: 'red',
      handoffBadge: 'Reserved',
      orderHeadline: 'Release could not finish after settle.',
      buyerSummary:
        'Your funds are still safely locked in the hold invoice. Retry releasing to complete payout.',
      sellerSummary:
        'Buyer triggered release, but settlement confirmation did not finish yet.',
      primaryActionLabel: `Retry release ${amountFormatted} ${assetLabel}`,
      secondaryActionLabel: 'Refresh status',
      recoveryActionLabel: 'Cancel and refund',
      safetyNote: 'Funds remain secured in escrow until settlement completes.',
      progressStep: 2,
      technicalPairLabel: 'Invoice: Received · Payment: Inflight',
      proofSteps: [
        { label: 'Payment request', state: 'complete', detail: 'Hold invoice accepted' },
        { label: 'Funds received', state: 'complete', detail: `${amountFormatted} ${assetLabel} locked` },
        { label: 'Payment in flight', state: 'failed', detail: 'Settlement retry required' },
        { label: 'Settlement released', state: 'pending', detail: 'Awaiting retry' },
      ],
    };
  }

  if (errorScenario === 'CANCEL_FALLBACK') {
    return {
      tone: 'amber',
      handoffBadge: 'Reserved',
      orderHeadline: 'Direct cancel failed — fallback refund ready.',
      buyerSummary:
        'Funds were already received by the hold node, so cancel requires a settle-and-refund return.',
      sellerSummary:
        'Buyer cancelled; escrow is returning locked funds to the buyer.',
      primaryActionLabel: 'Complete fallback refund',
      secondaryActionLabel: 'Refresh status',
      recoveryActionLabel: null,
      safetyNote: 'You do not need a support ticket. Fallback refund returns 100% to you.',
      progressStep: 2,
      technicalPairLabel: 'Invoice: Received · Payment: Inflight',
      proofSteps: [
        { label: 'Payment request', state: 'complete', detail: 'Hold invoice created' },
        { label: 'Funds received', state: 'complete', detail: 'Held by escrow node' },
        { label: 'Payment in flight', state: 'active', detail: 'Fallback refund queued' },
        { label: 'Settlement released', state: 'pending', detail: 'Returning to buyer' },
      ],
    };
  }

  if (errorScenario === 'PAYOUT_PENDING') {
    return {
      tone: 'amber',
      handoffBadge: 'Reserved',
      orderHeadline: 'Payout pending settlement.',
      buyerSummary:
        `Release was submitted for ${amountFormatted} ${assetLabel}. Waiting for final Fiber confirmation.`,
      sellerSummary:
        'Release submitted. Payout is routing to your destination and should settle in seconds.',
      primaryActionLabel: 'Check settlement status',
      secondaryActionLabel: null,
      recoveryActionLabel: null,
      safetyNote: 'Do not send twice. Refreshing checks the live invoice state.',
      progressStep: 2,
      technicalPairLabel: 'Invoice: Received · Payment: Inflight',
      proofSteps: [
        { label: 'Payment request', state: 'complete', detail: 'Hold invoice accepted' },
        { label: 'Funds received', state: 'complete', detail: `${amountFormatted} ${assetLabel} locked` },
        { label: 'Payment in flight', state: 'active', detail: 'Payout routing to seller' },
        { label: 'Settlement released', state: 'pending', detail: 'Confirming finality' },
      ],
    };
  }

  // No active order yet on an OPEN handoff
  if (!order) {
    if (handoffStatus === 'CANCELLED') {
      return {
        tone: 'neutral',
        handoffBadge: 'Cancelled',
        orderHeadline: 'Handoff closed by seller.',
        buyerSummary: 'This item is no longer accepting holds.',
        sellerSummary: 'You closed this handoff. No funds are locked.',
        primaryActionLabel: null,
        secondaryActionLabel: null,
        recoveryActionLabel: null,
        safetyNote: 'No money was locked or sent.',
        progressStep: 0,
        technicalPairLabel: 'Invoice: None · Payment: None',
        proofSteps: [
          { label: 'Payment request', state: 'pending', detail: 'Not created' },
          { label: 'Funds received', state: 'pending', detail: 'None' },
          { label: 'Payment in flight', state: 'pending', detail: 'None' },
          { label: 'Settlement released', state: 'pending', detail: 'None' },
        ],
      };
    }

    return {
      tone: 'amber',
      handoffBadge: 'Open',
      orderHeadline: `Lock ${amountFormatted} ${assetLabel} to reserve`,
      buyerSummary:
        'You are not sending money yet. Funds stay locked in escrow and only move when you release them.',
      sellerSummary:
        'Waiting for a buyer to lock funds in a hold invoice before you meet.',
      primaryActionLabel: `Lock ${amountFormatted} ${assetLabel}`,
      secondaryActionLabel: null,
      recoveryActionLabel: null,
      safetyNote: 'Cancel any time before release to return 100% of your funds.',
      progressStep: 0,
      technicalPairLabel: 'Invoice: None · Payment: None',
      proofSteps: [
        { label: 'Payment request', state: 'pending', detail: `Create a ${holdWindowHours}h hold invoice` },
        { label: 'Funds received', state: 'pending', detail: 'Locked until meetup' },
        { label: 'Payment in flight', state: 'pending', detail: 'Paused during inspection' },
        { label: 'Settlement released', state: 'pending', detail: 'Moves only on release' },
      ],
    };
  }

  if (errorScenario === 'PAYMENT_FAILED') {
    return {
      tone: 'red',
      handoffBadge: handoffStatus === 'RESERVED' ? 'Reserved' : 'Open',
      orderHeadline: 'The payment did not complete.',
      buyerSummary:
        order?.errorMessage ??
        'No funds were taken. The hold invoice is still open, so the payment can be retried.',
      sellerSummary:
        'The buyer tried to lock funds and the payment failed. Nothing reached escrow.',
      primaryActionLabel: 'Retry payment',
      secondaryActionLabel: order ? 'Refresh status' : null,
      recoveryActionLabel: 'Create a new hold',
      safetyNote: 'A failed payment moves nothing. Balances are unchanged.',
      progressStep: 1,
      technicalPairLabel: `Invoice: ${order?.invoiceStatus ?? 'Open'} · Payment: Failed`,
      proofSteps: [
        { label: 'Payment request', state: 'complete', detail: 'Hold invoice active' },
        { label: 'Funds received', state: 'failed', detail: 'Payment failed in routing' },
        { label: 'Payment in flight', state: 'pending', detail: 'Not delivered' },
        { label: 'Settlement released', state: 'pending', detail: 'Not settled' },
      ],
    };
  }

  if (errorScenario === 'EXPIRED_WHILE_POLLING' || order.status === 'EXPIRED') {
    return {
      tone: 'red',
      handoffBadge: 'Open',
      orderHeadline: 'Hold window expired.',
      buyerSummary:
        `This hold invoice timed out before funds were locked. No ${assetLabel} was taken.`,
      sellerSummary: 'The previous hold expired without payment. Listing is open again.',
      primaryActionLabel: 'Create a new hold',
      secondaryActionLabel: null,
      recoveryActionLabel: null,
      safetyNote: `Expired invoices cannot settle. Start a fresh ${holdWindowHours}h hold.`,
      progressStep: 1,
      technicalPairLabel: `Invoice: Expired · Payment: ${order.paymentStatus}`,
      proofSteps: [
        { label: 'Payment request', state: 'complete', detail: 'Hold invoice issued' },
        { label: 'Funds received', state: 'failed', detail: 'Timed out before lock' },
        { label: 'Payment in flight', state: 'pending', detail: 'Not started' },
        { label: 'Settlement released', state: 'pending', detail: 'Not settled' },
      ],
    };
  }

  switch (order.status) {
    case 'AWAITING_PAYMENT':
      return {
        tone: 'amber',
        handoffBadge: 'Open',
        orderHeadline: `Awaiting ${amountFormatted} ${assetLabel} lock`,
        buyerSummary:
          'You are not sending money to the seller yet. Pay the hold invoice so funds lock safely until you inspect.',
        sellerSummary:
          'A buyer generated a hold invoice. Do not hand over the item until funds show as Secured.',
        primaryActionLabel: demoMode
          ? 'Pay with demo wallet'
          : 'Open in external wallet',
        secondaryActionLabel: 'Cancel hold',
        recoveryActionLabel: 'Refresh status',
        safetyNote: 'Funds lock in escrow—not sent to seller until you confirm in person.',
        progressStep: 1,
        technicalPairLabel: `Invoice: ${order.invoiceStatus} · Payment: ${order.paymentStatus}`,
        proofSteps: [
          { label: 'Payment request', state: 'complete', detail: `Hold invoice active (${holdWindowHours}h window)` },
          { label: 'Funds received', state: 'active', detail: 'Waiting for wallet lock' },
          { label: 'Payment in flight', state: 'pending', detail: 'Not routed yet' },
          { label: 'Settlement released', state: 'pending', detail: 'Locked until inspection' },
        ],
      };

    case 'HELD':
      return {
        tone: 'mint',
        handoffBadge: 'Reserved',
        orderHeadline: 'Funds secured in escrow.',
        buyerSummary:
          `${amountFormatted} ${assetLabel} is locked—not sent to the seller. Meet, inspect the item, then release or cancel.`,
        sellerSummary:
          `Funds secured, not captured. ${amountFormatted} ${assetLabel} is locked by the buyer. Meet to inspect; funds release after buyer confirms.`,
        primaryActionLabel: `Release ${amountFormatted} ${assetLabel} to seller`,
        secondaryActionLabel: 'Cancel and refund',
        recoveryActionLabel: null,
        safetyNote: 'Release is final. Cancel returns the locked funds to you.',
        progressStep: 2,
        technicalPairLabel: `Invoice: ${order.invoiceStatus} · Payment: ${order.paymentStatus}`,
        proofSteps: [
          { label: 'Payment request', state: 'complete', detail: 'Hold invoice accepted' },
          { label: 'Funds received', state: 'complete', detail: `${amountFormatted} ${assetLabel} held in escrow` },
          { label: 'Payment in flight', state: 'active', detail: 'Held pending buyer inspection' },
          { label: 'Settlement released', state: 'pending', detail: 'Awaiting release or cancel' },
        ],
      };

    case 'RELEASED':
      return {
        tone: 'blue',
        handoffBadge: 'Sold',
        orderHeadline: 'Released to seller.',
        buyerSummary:
          `Final settlement complete. ${amountFormatted} ${assetLabel} was released to the seller.`,
        sellerSummary:
          `Payment settled. ${order.netToSellerRusd} ${assetLabel} net released after a ${feePercentLabel()} seller fee.`,
        primaryActionLabel: null,
        secondaryActionLabel: null,
        recoveryActionLabel: null,
        safetyNote: 'This escrow is closed and final.',
        progressStep: 3,
        technicalPairLabel: `Invoice: ${order.invoiceStatus} · Payment: ${order.paymentStatus}`,
        proofSteps: [
          { label: 'Payment request', state: 'complete', detail: 'Hold invoice accepted' },
          { label: 'Funds received', state: 'complete', detail: `${amountFormatted} ${assetLabel} locked` },
          { label: 'Payment in flight', state: 'complete', detail: 'Settlement verified' },
          { label: 'Settlement released', state: 'complete', detail: 'Final payout settled' },
        ],
      };

    case 'CANCELLED':
      return {
        tone: 'neutral',
        handoffBadge: 'Open',
        orderHeadline: 'Refunded.',
        buyerSummary:
          `${amountFormatted} ${assetLabel} was returned to your wallet. No seller fee was charged.`,
        sellerSummary:
          'The buyer cancelled the hold and funds were returned. You can keep the listing open.',
        primaryActionLabel: 'Create a new hold',
        secondaryActionLabel: null,
        recoveryActionLabel: null,
        safetyNote: 'Cancelled holds cannot settle. Funds are back in your balance.',
        progressStep: 1,
        technicalPairLabel: `Invoice: ${order.invoiceStatus} · Payment: ${order.paymentStatus}`,
        proofSteps: [
          { label: 'Payment request', state: 'complete', detail: 'Hold invoice closed' },
          { label: 'Funds received', state: 'failed', detail: 'Hold cancelled · funds returned' },
          { label: 'Payment in flight', state: 'pending', detail: 'Aborted cleanly' },
          { label: 'Settlement released', state: 'pending', detail: 'Not settled' },
        ],
      };
  }
}

export function truncateMiddle(value: string, head = 14, tail = 10): string {
  if (value.length <= head + tail + 3) return value;
  return `${value.slice(0, head)}…${value.slice(-tail)}`;
}

export function generateDeterministicHash(seed: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < seed.length; i++) {
    const ch = seed.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 0x01000193);
    h2 = Math.imul(h2 ^ (ch + i), 0x85ebca6b);
  }
  const part = (n: number) => (n >>> 0).toString(16).padStart(8, '0');
  return `0x${part(h1)}${part(h2)}${part(h1 ^ h2)}${part(h1 + h2)}${part(h2 ^ 0xdeadbeef)}${part(h1 ^ 0xcafebabe)}${part(h1 + 17)}${part(h2 + 31)}`;
}

export function getShortVerificationCode(
  handoffId: string,
  orderId?: string | null
): string {
  const hash = generateDeterministicHash(`${handoffId}:${orderId ?? 'open'}`);
  return hash.slice(2, 8).toUpperCase();
}

export function createOrderForHandoff(
  handoff: Pick<HandoffItem, 'id' | 'priceRusd'>,
  now = new Date()
): EscrowOrder {
  const breakdown = calculateFeeBreakdown(handoff.priceRusd);
  const stamp = now.getTime();
  const expires = new Date(stamp + 24 * 60 * 60 * 1000);
  const hash = generateDeterministicHash(`${handoff.id}:${stamp}`);
  const invoiceBody = hash.slice(2, 34);
  return {
    id: `ord_${stamp.toString(36)}`,
    handoffId: handoff.id,
    status: 'AWAITING_PAYMENT',
    invoiceStatus: 'Open',
    paymentStatus: 'Created',
    invoice: `fibt1${assetLabel.toLowerCase()}${breakdown.amountFormatted.replace(/,/g, '')}q9${invoiceBody}hold`,
    paymentHash: hash,
    amountRusd: breakdown.amountFormatted,
    sellerFeeRusd: breakdown.feeFormatted,
    netToSellerRusd: breakdown.netFormatted,
    createdAt: now.toISOString(),
    expiresAt: expires.toISOString(),
    heldAt: null,
    settledAt: null,
    cancelledAt: null,
    errorScenario: 'NONE',
  };
}
