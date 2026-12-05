import {
  createSessionRecord,
  getHandoff,
  getSession,
  listSessionsForHandoff,
  saveSession,
} from "@/lib/db/repo";
import type { Session } from "@/lib/db/types";
import { getEnv } from "@/lib/env";
import { formatUnits, fromHexQuantity, parseUnits, toHexQuantity } from "@/lib/fiber/amounts";
import { getAssetConfig, getEscrowClient, getPayerClient } from "@/lib/fiber";
import type { Channel } from "@/lib/fiber/types";
import { AppError } from "@/lib/http/errors";
import type { AssetSymbol } from "@/lib/types";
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

type AssetConfig = ReturnType<typeof getAssetConfig>;

function fundingMatches(funding: Channel["funding_udt_type_script"], asset: AssetConfig): boolean {
  if (asset.udtTypeScript === null) return funding === null || funding === undefined;
  if (!funding) return false;
  return (
    funding.code_hash.toLowerCase() === asset.udtTypeScript.code_hash.toLowerCase() &&
    funding.args.toLowerCase() === asset.udtTypeScript.args.toLowerCase()
  );
}

function pickMeterChannel(channels: Channel[], asset: AssetConfig, need: bigint): Channel | null {
  return (
    channels.find((channel) => {
      if (channel.state?.state_name !== "ChannelReady") return false;
      if (!fundingMatches(channel.funding_udt_type_script ?? null, asset)) return false;
      const local = channel.local_balance ? fromHexQuantity(channel.local_balance) : 0n;
      return local > need;
    }) ?? null
  );
}

export type SessionView = {
  id: string;
  handoffId: string;
  status: Session["status"];
  asset: AssetSymbol;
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
  return {
    id: session.id,
    handoffId: session.handoffId,
    status: session.status,
    asset: asset.symbol,
    amountPerUnit: formatUnits(tick, asset.decimals, asset.decimals),
    maxUnits: session.maxTicks,
    unitsUsed: session.ticks.length,
    unitsRemaining: Math.max(0, session.maxTicks - session.ticks.length),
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
  assertAssetMatchesConfig(handoff.asset, asset.symbol);

  if (
    !Number.isInteger(input.maxUnits) ||
    input.maxUnits < MIN_UNITS ||
    input.maxUnits > MAX_UNITS
  ) {
    throw new AppError("VALIDATION_ERROR", `Authorise ${MIN_UNITS}-${MAX_UNITS} units`, 400);
  }

  const tickAmount = parseUnits(handoff.price, asset.decimals);
  if (tickAmount <= 0n) {
    throw new AppError("VALIDATION_ERROR", "Price must be greater than zero", 400);
  }

  const [channels, escrowInfo] = await Promise.all([
    getPayerClient().listChannels(),
    getEscrowClient().nodeInfo(),
  ]);
  const channel = pickMeterChannel(channels.channels, asset, tickAmount);
  if (!channel?.channel_id) {
    throw new AppError(
      "INSUFFICIENT_LIQUIDITY",
      `No ready ${asset.symbol} channel with enough outbound balance to meter payments.`,
      409,
    );
  }

  const session: Session = {
    id: newId("ses"),
    handoffId: handoff.id,
    channelId: channel.channel_id,
    targetPubkey: escrowInfo.pubkey ?? channel.pubkey ?? "",
    status: "RUNNING",
    tickAmount: toHexQuantity(tickAmount),
    maxTicks: input.maxUnits,
    ticks: [],
    spent: toHexQuantity(0n),
    createdAt: nowIso(),
  };

  return toView(await createSessionRecord(session));
}

async function waitForPayment(paymentHash: string) {
  const payer = getPayerClient();
  let payment = await payer.getPayment(paymentHash);
  for (let attempt = 0; attempt < 12 && payment.status === "Inflight"; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 700));
    payment = await payer.getPayment(paymentHash);
  }
  return payment;
}

export async function tickSession(id: string): Promise<SessionView> {
  const session = await getSession(id);
  if (!session) throw new AppError("NOT_FOUND", "Session not found", 404);
  if (session.status !== "RUNNING") {
    throw new AppError("CONFLICT", "This meter is not running", 409);
  }
  if (session.ticks.length >= session.maxTicks) {
    throw new AppError("CONFLICT", "This meter reached its authorised cap", 409);
  }

  const asset = getAssetConfig();
  const env = getEnv();
  const amount = fromHexQuantity(session.tickAmount);

  let payment;
  try {
    // Same fee policy as the escrow rail: an explicit `max_fee_amount` derived from
    // PAYER_MAX_FEE_BPS, because FNN's default is `max_fee_rate` 5 per thousand
    // (0.5%) with no absolute cap (`fiber-json-types/src/payment.rs:209`).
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
    await saveSession(
      { ...session, status: "FAILED", lastError: message, stoppedAt: nowIso() },
      {
        handoffId: session.handoffId,
        type: "session.failed",
        message: `Meter tick failed: ${message}`,
      },
    );
    throw error;
  }

  const tick = {
    paymentHash: payment.payment_hash,
    amount: session.tickAmount,
    status: payment.status,
    at: nowIso(),
  };
  const ticks = [...session.ticks, tick];
  const spent =
    payment.status === "Success"
      ? fromHexQuantity(session.spent) + amount
      : fromHexQuantity(session.spent);
  const completed = ticks.length >= session.maxTicks;

  const saved = await saveSession(
    {
      ...session,
      ticks,
      spent: toHexQuantity(spent),
      status: completed ? "COMPLETED" : "RUNNING",
      ...(completed ? { stoppedAt: nowIso() } : {}),
    },
    {
      handoffId: session.handoffId,
      type: "session.tick",
      message: `Meter tick ${ticks.length}/${session.maxTicks}: ${payment.status}`,
      data: { paymentHash: payment.payment_hash },
    },
  );
  return toView(saved);
}

export async function stopSession(id: string): Promise<SessionView> {
  const session = await getSession(id);
  if (!session) throw new AppError("NOT_FOUND", "Session not found", 404);
  if (session.status !== "RUNNING") return toView(session);

  return toView(
    await saveSession(
      { ...session, status: "COMPLETED", stoppedAt: nowIso() },
      {
        handoffId: session.handoffId,
        type: "session.stopped",
        message: `Meter stopped after ${session.ticks.length} units`,
      },
    ),
  );
}

export async function readSession(id: string): Promise<SessionView> {
  const session = await getSession(id);
  if (!session) throw new AppError("NOT_FOUND", "Session not found", 404);
  return toView(session);
}

/**
 * Sessions for one listing, newest first. The client needs this after a reload: a
 * meter that was started in another tab (or before a crash) is only closeable if its
 * id can be discovered again.
 */
export async function listSessions(handoffId: string): Promise<SessionView[]> {
  return (await listSessionsForHandoff(handoffId)).map(toView);
}
