import { getEnv } from "@/lib/env";
import { AppError } from "@/lib/http/errors";
import { newId } from "@/lib/utils/ids";
import { nowIso } from "@/lib/utils/time";
import { JsonStore, resolveDbPath } from "./store";
import type {
  Db,
  Event,
  Handoff,
  HandoffStatus,
  ListingMode,
  Order,
  Seller,
  Session,
} from "./types";

let store: JsonStore | null = null;

export function getStore(): JsonStore {
  if (!store) store = new JsonStore(resolveDbPath(getEnv().dataDir));
  return store;
}

function pushEvent(
  db: Db,
  event: Omit<Event, "id" | "createdAt">,
): Event {
  const record: Event = {
    id: newId("evt"),
    createdAt: nowIso(),
    ...event,
  };
  db.events.push(record);
  return record;
}

export async function listHandoffs(): Promise<Handoff[]> {
  const db = await getStore().read();
  return [...db.handoffs].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getHandoff(id: string): Promise<Handoff | null> {
  const db = await getStore().read();
  return db.handoffs.find((handoff) => handoff.id === id) ?? null;
}

export async function getOrder(id: string): Promise<Order | null> {
  const db = await getStore().read();
  return db.orders.find((order) => order.id === id) ?? null;
}

export async function listOrdersForHandoff(handoffId: string): Promise<Order[]> {
  const db = await getStore().read();
  return db.orders
    .filter((order) => order.handoffId === handoffId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getActiveOrderForHandoff(handoffId: string): Promise<Order | null> {
  const orders = await listOrdersForHandoff(handoffId);
  return (
    orders.find((order) => order.status === "AWAITING_PAYMENT" || order.status === "HELD") ??
    orders[0] ??
    null
  );
}

export type CreateHandoffRecord = {
  sellerName?: string;
  title: string;
  description: string;
  /** Sale price; required unless the listing is rent-only. */
  price?: string;
  /** Per-unit rental price; required unless the listing is sale-only. */
  rentPrice?: string;
  mode: ListingMode;
  asset: Handoff["asset"];
  images?: string[];
  meetupStart: string;
  meetupEnd: string;
  location: string;
};

export async function createHandoff(input: CreateHandoffRecord): Promise<Handoff> {
  return getStore().mutate((db) => {
    const sellerName = input.sellerName?.trim() || "Demo seller";
    let seller: Seller | undefined = db.sellers.find((candidate) => candidate.name === sellerName);
    if (!seller) {
      seller = {
        id: newId("sel"),
        name: sellerName,
        createdAt: nowIso(),
      };
      db.sellers.push(seller);
    }

    const handoff: Handoff = {
      id: newId("ho"),
      sellerId: seller.id,
      title: input.title,
      description: input.description,
      ...(input.price ? { price: input.price } : {}),
      ...(input.rentPrice ? { rentPrice: input.rentPrice } : {}),
      mode: input.mode,
      asset: input.asset,
      ...(input.images && input.images.length > 0 ? { images: input.images } : {}),
      meetupStart: input.meetupStart,
      meetupEnd: input.meetupEnd,
      location: input.location,
      status: "OPEN",
      createdAt: nowIso(),
    };

    db.handoffs.push(handoff);
    pushEvent(db, {
      handoffId: handoff.id,
      type: "handoff.created",
      message: `Handoff created for ${handoff.price} ${handoff.asset}`,
    });
    return handoff;
  });
}

export async function reserveHandoff(handoffId: string): Promise<Handoff> {
  return getStore().mutate((db) => {
    const handoff = db.handoffs.find((candidate) => candidate.id === handoffId);
    if (!handoff) throw new AppError("NOT_FOUND", "Handoff not found", 404);
    if (handoff.status !== "OPEN") {
      throw new AppError("CONFLICT", "This handoff is no longer available", 409);
    }
    handoff.status = "RESERVED";
    return handoff;
  });
}

export async function setHandoffStatus(
  handoffId: string,
  status: HandoffStatus,
): Promise<void> {
  await getStore().mutate((db) => {
    const handoff = db.handoffs.find((candidate) => candidate.id === handoffId);
    if (handoff) handoff.status = status;
  });
}

/** Store the seller's payout invoice on the listing (and its active order, if any). */
export async function setPayoutInvoice(handoffId: string, payoutInvoice: string): Promise<Handoff> {
  return getStore().mutate((db) => {
    const handoff = db.handoffs.find((candidate) => candidate.id === handoffId);
    if (!handoff) throw new AppError("NOT_FOUND", "Handoff not found", 404);
    handoff.payoutInvoice = payoutInvoice;

    const active = db.orders.find(
      (candidate) =>
        candidate.handoffId === handoffId &&
        (candidate.status === "AWAITING_PAYMENT" || candidate.status === "HELD"),
    );
    if (active) active.payoutInvoice = payoutInvoice;

    pushEvent(db, {
      handoffId,
      type: "handoff.payout_set",
      message: "Seller payout invoice saved",
    });
    return handoff;
  });
}

export async function createOrderRecord(order: Order): Promise<Order> {
  return getStore().mutate((db) => {
    const handoff = db.handoffs.find((candidate) => candidate.id === order.handoffId);
    if (!handoff) throw new AppError("NOT_FOUND", "Handoff not found", 404);

    const active = db.orders.find(
      (candidate) =>
        candidate.handoffId === order.handoffId &&
        (candidate.status === "AWAITING_PAYMENT" || candidate.status === "HELD"),
    );
    if (active) {
      throw new AppError("CONFLICT", "Another buyer is already in this handoff", 409);
    }

    handoff.status = "RESERVED";
    db.orders.push(order);
    pushEvent(db, {
      handoffId: order.handoffId,
      orderId: order.id,
      type: "order.created",
      message: `Escrow requested for ${order.amount} ${order.asset}`,
    });
    return order;
  });
}

export async function saveOrder(order: Order, event: Omit<Event, "id" | "createdAt">): Promise<Order> {
  return getStore().mutate((db) => {
    const index = db.orders.findIndex((candidate) => candidate.id === order.id);
    if (index === -1) throw new AppError("NOT_FOUND", "Order not found", 404);
    db.orders[index] = order;
    pushEvent(db, event);
    return order;
  });
}

export async function listEventsForOrder(orderId: string): Promise<Event[]> {
  const db = await getStore().read();
  return db.events
    .filter((event) => event.orderId === orderId)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

/** A meter with no activity for this long is treated as abandoned. */
export const STALE_SESSION_MS = 30 * 60 * 1000;

export function lastActivityMs(session: Session): number {
  const stamps = [session.createdAt, ...session.ticks.map((tick) => tick.at)];
  return Math.max(...stamps.map((stamp) => Date.parse(stamp) || 0));
}

export async function createSessionRecord(session: Session): Promise<Session> {
  return getStore().mutate((db) => {
    const handoff = db.handoffs.find((candidate) => candidate.id === session.handoffId);
    if (!handoff) throw new AppError("NOT_FOUND", "Handoff not found", 404);

    // Enforced inside the store's write lock so two concurrent starts cannot both
    // pass the check and bill the same buyer twice. A meter whose client died is
    // closed instead of blocking the listing forever.
    const running = db.sessions.find(
      (candidate) => candidate.handoffId === session.handoffId && candidate.status === "RUNNING",
    );
    if (running) {
      if (Date.now() - lastActivityMs(running) < STALE_SESSION_MS) {
        throw new AppError("CONFLICT", "This handoff already has a running meter", 409);
      }
      running.status = "COMPLETED";
      running.stoppedAt = new Date().toISOString();
      pushEvent(db, {
        handoffId: running.handoffId,
        type: "session.abandoned",
        message: `Closed idle meter ${running.id} after ${running.ticks.length} units`,
      });
    }

    db.sessions.push(session);
    pushEvent(db, {
      handoffId: session.handoffId,
      type: "session.started",
      message: `Meter started at ${session.tickAmount} per unit, capped at ${session.maxTicks} units`,
    });
    return session;
  });
}

export async function getSession(id: string): Promise<Session | null> {
  const db = await getStore().read();
  return db.sessions.find((session) => session.id === id) ?? null;
}

export async function listSessionsForHandoff(handoffId: string): Promise<Session[]> {
  const db = await getStore().read();
  return db.sessions
    .filter((session) => session.handoffId === handoffId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function saveSession(
  session: Session,
  event?: Omit<Event, "id" | "createdAt">,
): Promise<Session> {
  return getStore().mutate((db) => {
    const index = db.sessions.findIndex((candidate) => candidate.id === session.id);
    if (index === -1) throw new AppError("NOT_FOUND", "Session not found", 404);
    db.sessions[index] = session;
    if (event) pushEvent(db, event);
    return session;
  });
}

export type HandoffView = {
  handoff: Handoff;
  order: Order | null;
};

export async function getHandoffView(handoffId: string): Promise<HandoffView | null> {
  const handoff = await getHandoff(handoffId);
  if (!handoff) return null;
  return { handoff, order: await getActiveOrderForHandoff(handoffId) };
}
