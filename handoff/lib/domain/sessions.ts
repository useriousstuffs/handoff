import {
  createSessionRecord,
  getHandoff,
  getSession,
  listSessionsForHandoff,
  saveSession,
} from "@/lib/db/repo";
import type { Session } from "@/lib/db/types";
import { getEnv } from "@/lib/env";
import {
  formatUnits,
  fromHexQuantity,
  parseUnits,
  toHexQuantity,
} from "@/lib/fiber/amounts";
import { getAssetConfig, getEscrowClient, getPayerClient } from "@/lib/fiber";
import type { Channel } from "@/lib/fiber/types";
import { AppError } from "@/lib/http/errors";
import { newId } from "@/lib/utils/ids";
import { nowIso } from "@/lib/utils/time";
import { assertAssetMatchesConfig } from "./orders";

/**
 * Meter mode.
 *
 * A metered session pays per unit of use with invoice-free (keysend) payments from
 * the buyer's node to the merchant's node. Fiber has no "subscribe" primitive: a
 * meter is repeated keysend TLCs over an existing channel, each one a real payment,
 * capped by the number of units the buyer authorised. Nothing is locked up front, so
 * there is no deposit and no refund path to build.
 *
 * Docs: unidirectional channels are described as the natural fit for streaming
 * ("typical use case: streaming, merchant receiving"), and `send_payment` accepts
 * `keysend: true` with `target_pubkey` + `amount` (random hash generated). This build
 * requires every channel participant to fund >= 100 CKB (`config.rs` defaults), so a
 * one-way channel costs the merchant a 100 CKB reserve; the meter therefore reuses a
 * ready channel instead of opening one per session.
 */

export const MIN_UNITS = 1;
export const MAX_UNITS = 240;

/**
 * A session may not authorise more than this share of the channel's outbound
 * balance. The payer node is a platform-hosted wallet, so a session (or a script
 * pretending to be a buyer) must not be able to drain it in one go.
 */
export const MAX_SESSION_SHARE_PERCENT = 25;

/** Ticks that may still move money. Failed ticks are kept for audit but not counted. */
export function activeTickCount(session: Session): number {
  return session.ticks.filter((tick) => tick.status !== "Failed").length;
}

/** True when the session's authorised cap fits inside the spend guard. */
export function capWithinGuard(cap: bigint, localBalance: bigint): boolean {
  if (cap <= 0n || localBalance <= 0n) return false;
  return cap * 100n <= localBalance * BigInt(MAX_SESSION_SHARE_PERCENT);
}

type AssetConfig = ReturnType<typeof getAssetConfig>;

function fundingMatches(funding: Channel["funding_udt_type_script"], asset: AssetConfig): boolean {
  if (asset.udtTypeScript === null) return funding === null || funding === undefined;
  if (!funding) return false;
  return (
    funding.code_hash.toLowerCase() === asset.udtTypeScript.code_hash.toLowerCase() &&
    funding.args.toLowerCase() === asset.udtTypeScript.args.toLowerCase()
  );
}

function pickMeterChannel(channels: Channel[], asset: AssetConfig, cap: bigint): Channel | null {
  return (
    channels.find((channel) => {
      if (channel.state?.state_name !== "ChannelReady") return false;
      if (!fundingMatches(channel.funding_udt_type_script ?? null, asset)) return false;
      const local = channel.local_balance ? fromHexQuantity(channel.local_balance) : 0n;
      return capWithinGuard(cap, local);
    }) ?? null
  );
}

export type SessionView = {
  id: string;
  handoffId: string;
  status: Session["status"];
  /** Ticker shown for the session, e.g. `CKB` or `cWBTC`. */
  asset: string;
  amountPerUnit: string;
  maxUnits: number;
  unitsUsed: number;
  unitsRemaining: number;
  spent: string;
  remainingCap: string;
  channelId: string;
  createdAt: string;
  stoppedAt?: string;
  lastError?: string;
  ticks: Array<{ paymentHash: string; status: string; at: string }>;
};

function toView(session: Session): SessionView {
  const asset = getAssetConfig();
  const tick = fromHexQuantity(session.tickAmount);
  const spent = fromHexQuantity(session.spent);
  const cap = tick * BigInt(session.maxTicks);
  const used = activeTickCount(session);
  return {
    id: session.id,
    handoffId: session.handoffId,
    status: session.status,
    asset: asset.symbol,
    amountPerUnit: formatUnits(tick, asset.decimals, asset.decimals),
    maxUnits: session.maxTicks,
    unitsUsed: used,
    unitsRemaining: Math.max(0, session.maxTicks - used),
    spent: formatUnits(spent, asset.decimals, asset.decimals),
    remainingCap: formatUnits(cap > spent ? cap - spent : 0n, asset.decimals, asset.decimals),
    channelId: session.channelId,
    createdAt: session.createdAt,
    ...(session.stoppedAt ? { stoppedAt: session.stoppedAt } : {}),
    ...(session.lastError ? { lastError: session.lastError } : {}),
    ticks: session.ticks.map((entry) => ({
      paymentHash: entry.paymentHash,
      status: entry.status,
      at: entry.at,
    })),
  };
}


export async function startSession(input: {
  handoffId: string;
  maxUnits: number;
}): Promise<SessionView> {
  const handoff = await getHandoff(input.handoffId);
  if (!handoff) throw new AppError("NOT_FOUND", "Handoff not found", 404);

  // Metering a finished listing would charge for something no longer on offer.
  if (handoff.status === "SOLD" || handoff.status === "CANCELLED") {
    throw new AppError("CONFLICT", "This handoff is closed and cannot be metered", 409);
  }

  const asset = getAssetConfig();
  assertAssetMatchesConfig(handoff.asset, asset.rail);

  if (
    !Number.isInteger(input.maxUnits) ||
    input.maxUnits < MIN_UNITS ||
    input.maxUnits > MAX_UNITS
  ) {
    throw new AppError("VALIDATION_ERROR", `Authorise ${MIN_UNITS}-${MAX_UNITS} units`, 400);
  }

  const mode = handoff.mode ?? "BOTH";
  if (mode === "SALE" || !handoff.rentPrice) {
    throw new AppError(
      "CONFLICT",
      "This listing is for sale only — buy it with escrow instead of metering it.",
      409,
    );
  }

  const tickAmount = parseUnits(handoff.rentPrice, asset.decimals);
  if (tickAmount <= 0n) {
    throw new AppError("VALIDATION_ERROR", "Rental price must be greater than zero", 400);
  }

  const [channels, escrowInfo] = await Promise.all([
    getPayerClient().listChannels(),
    getEscrowClient().nodeInfo(),
  ]);
  const cap = tickAmount * BigInt(input.maxUnits);
  const channel = pickMeterChannel(channels.channels, asset, cap);
  if (!channel?.channel_id) {
    throw new AppError(
      "INSUFFICIENT_LIQUIDITY",
      `No ready ${asset.symbol} channel can cover ${formatUnits(cap, asset.decimals, asset.decimals)} ${asset.symbol} ` +
        `(at most ${MAX_SESSION_SHARE_PERCENT}% of its outbound balance). Lower the units or the price.`,
      409,
    );
  }

  const targetPubkey = escrowInfo.pubkey ?? channel.pubkey;
  if (!targetPubkey) {
    // A keysend payment needs a destination. Guessing one, or sending to "", would
    // either pay the wrong node or fail opaquely, so refuse to start the meter.
    throw new AppError(
      "FIBER_RPC_ERROR",
      "The merchant node did not report a pubkey, so the meter has no destination.",
      502,
    );
  }

  const session: Session = {
    id: newId("ses"),
    handoffId: handoff.id,
    channelId: channel.channel_id,
    targetPubkey,
    status: "RUNNING",
    tickAmount: toHexQuantity(tickAmount),
    maxTicks: input.maxUnits,
    ticks: [],
    spent: toHexQuantity(0n),
    createdAt: nowIso(),
  };

  return toView(await createSessionRecord(session));
}

/** Ticks currently being sent, so a session can never have two in flight. */
const ticksInFlight = new Set<string>();

async function waitForPayment(paymentHash: string) {
  const payer = getPayerClient();
  let payment = await payer.getPayment(paymentHash);
  for (let attempt = 0; attempt < 15 && payment.status === "Inflight"; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 700));
    payment = await payer.getPayment(paymentHash);
  }
  return payment;
}

/**
 * Re-read in-flight ticks and update their status. Settlement is asynchronous, so a
 * tick that was Inflight when we last looked may have succeeded since; without this
 * the meter under-reports what the buyer actually paid.
 */
async function reconcileSession(session: Session): Promise<Session> {
  const pending = session.ticks.filter(
    (tick) => tick.status === "Inflight" && tick.paymentHash.startsWith("0x"),
  );
  if (pending.length === 0) return session;

  let changed = false;
  const ticks = [...session.ticks];
  let spent = fromHexQuantity(session.spent);

  for (const tick of pending) {
    try {
      const payment = await getPayerClient().getPayment(tick.paymentHash);
      if (payment.status === tick.status) continue;
      const index = ticks.findIndex((entry) => entry.paymentHash === tick.paymentHash);
      if (index === -1) continue;
      ticks[index] = { ...ticks[index]!, status: payment.status };
      if (payment.status === "Success") {
        spent += fromHexQuantity(tick.amount);
      }
      changed = true;
    } catch {
      // Node unavailable: keep the tick as Inflight and try again on the next read.
    }
  }

  if (!changed) return session;
  return saveSession(
    { ...session, ticks, spent: toHexQuantity(spent) },
    {
      handoffId: session.handoffId,
      type: "session.reconciled",
      message: `Meter reconciled ${pending.length} in-flight tick(s)`,
    },
  );
}

async function channelLocal(channelId: string): Promise<bigint | null> {
  try {
    const list = await getPayerClient().listChannels();
    const channel = list.channels.find((entry) => entry.channel_id === channelId);
    return channel?.local_balance ? fromHexQuantity(channel.local_balance) : null;
  } catch {
    return null;
  }
}

export async function tickSession(id: string): Promise<SessionView> {
  if (ticksInFlight.has(id)) {
    throw new AppError("CONFLICT", "A meter tick is already in flight", 409);
  }
  ticksInFlight.add(id);
  try {
    return await sendTick(id);
  } finally {
    ticksInFlight.delete(id);
  }
}

async function sendTick(id: string): Promise<SessionView> {
  const session = await getSession(id);
  if (!session) throw new AppError("NOT_FOUND", "Session not found", 404);
  if (session.status !== "RUNNING") {
    throw new AppError("CONFLICT", "This meter is not running", 409);
  }
  if (activeTickCount(session) >= session.maxTicks) {
    throw new AppError("CONFLICT", "This meter reached its authorised cap", 409);
  }

  const asset = getAssetConfig();
  const env = getEnv();
  const amount = fromHexQuantity(session.tickAmount);
  // FNN rejects keysend payments that carry a caller-supplied hash
  // ("keysend payment should not have payment_hash"), so the hash is generated by the
  // node and we cannot look the payment up if the request fails after dispatch.
  // A balance check below covers that case instead.
  const localBefore = await channelLocal(session.channelId);

  let payment;
  try {
    const maxFee = (amount * BigInt(env.payerMaxFeeBps)) / 10_000n;
    payment = await getPayerClient().sendPayment({
      target_pubkey: session.targetPubkey,
      amount: toHexQuantity(amount),
      keysend: true,
      ...(asset.udtTypeScript ? { udt_type_script: asset.udtTypeScript } : {}),
      max_fee_amount: toHexQuantity(maxFee > 0n ? maxFee : 1n),
      timeout: toHexQuantity(BigInt(env.paymentTimeoutSeconds)),
    });
    payment = await waitForPayment(payment.payment_hash);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const localAfter = await channelLocal(session.channelId);
    const dispatched =
      localBefore !== null && localAfter !== null && localBefore - localAfter >= amount;

    // If the channel actually lost the amount, treat it as a pending tick so the cap
    // accounts for money that moved; otherwise the request never left the node and the
    // session stays retryable.
    const ticks = dispatched
      ? [
          ...session.ticks,
          {
            paymentHash: `unknown-${Date.now()}`,
            amount: session.tickAmount,
            status: "Inflight" as const,
            at: nowIso(),
          },
        ]
      : session.ticks;

    await saveSession(
      { ...session, ticks, lastError: message },
      {
        handoffId: session.handoffId,
        type: dispatched ? "session.tick_unconfirmed" : "session.tick_error",
        message: dispatched
          ? `Meter tick dispatched but unconfirmed: ${message}`
          : `Meter tick not sent: ${message}`,
      },
    );
    throw new AppError("PAYMENT_FAILED", `Meter tick failed: ${message}`, 409);
  }

  const at = nowIso();
  const nextTick = {
    paymentHash: payment.payment_hash,
    amount: session.tickAmount,
    status: payment.status,
    at,
  };

  if (payment.status === "Failed") {
    // No money moved: record it for audit, do not count it against the cap.
    const saved = await saveSession(
      {
        ...session,
        ticks: [...session.ticks, nextTick],
        lastError: payment.failed_error ?? "Meter tick failed",
      },
      {
        handoffId: session.handoffId,
        type: "session.tick_failed",
        message: "Meter tick failed; nothing was charged",
        data: { paymentHash: payment.payment_hash },
      },
    );
    return toView(saved);
  }

  const ticks = [...session.ticks, nextTick];
  const spent =
    payment.status === "Success"
      ? fromHexQuantity(session.spent) + amount
      : fromHexQuantity(session.spent);
  const inFlight = payment.status === "Inflight";
  const completed = !inFlight && activeTickCount({ ...session, ticks }) >= session.maxTicks;

  const saved = await saveSession(
    {
      ...session,
      ticks,
      spent: toHexQuantity(spent),
      status: completed ? "COMPLETED" : "RUNNING",
      ...(inFlight ? { lastError: "Payment still in flight; it will be reconciled" } : {}),
      ...(completed ? { stoppedAt: nowIso() } : {}),
    },
    {
      handoffId: session.handoffId,
      type: "session.tick",
      message: `Meter tick ${activeTickCount({ ...session, ticks })}/${session.maxTicks}: ${payment.status}`,
      data: { paymentHash: payment.payment_hash },
    },
  );
  return toView(saved);
}
export async function stopSession(id: string): Promise<SessionView> {
  const found = await getSession(id);
  if (!found) throw new AppError("NOT_FOUND", "Session not found", 404);
  const session = await reconcileSession(found);
  if (session.status !== "RUNNING") return toView(session);

  return toView(
    await saveSession(
      { ...session, status: "COMPLETED", stoppedAt: nowIso() },
      {
        handoffId: session.handoffId,
        type: "session.stopped",
        message: `Meter stopped after ${activeTickCount(session)} units`,
      },
    ),
  );
}

export async function readSession(id: string): Promise<SessionView> {
  const session = await getSession(id);
  if (!session) throw new AppError("NOT_FOUND", "Session not found", 404);
  return toView(await reconcileSession(session));
}

/**
 * Sessions for one listing, newest first. The client needs this after a reload: a
 * meter that was started in another tab (or before a crash) is only closeable if its
 * id can be discovered again.
 */
export async function listSessions(handoffId: string): Promise<SessionView[]> {
  const sessions = await listSessionsForHandoff(handoffId);
  const views: SessionView[] = [];
  for (const session of sessions) {
    views.push(toView(session.status === "RUNNING" ? await reconcileSession(session) : session));
  }
  return views;
}
