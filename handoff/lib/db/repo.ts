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
  if (!store) {
    const env = getEnv();
    store = new JsonStore(resolveDbPath(env.dataDir), env.kvRest);
  }
  return store;
}

/** The store rewrites the whole document, so the event trail is capped. */
export const MAX_EVENTS = 5000;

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
  // A long-lived demo accumulates events forever; keep the newest and drop the
  // oldest so every read/write does not grow without bound.
  if (db.events.length > MAX_EVENTS) {
    db.events.splice(0, db.events.length - MAX_EVENTS);
  }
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
  /** Stable id for seeded demo listings; generated when omitted. */
  id?: string;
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
      // Demo listings pass a stable id so a link survives an instance reset.
      id: input.id ?? newId("ho"),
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
    // A rent-only listing has no sale price, so the message must not read "undefined".
    const priceLabel = handoff.price
      ? `${handoff.price} ${handoff.asset}`
      : `${handoff.rentPrice} ${handoff.asset}/unit`;
    pushEvent(db, {
      handoffId: handoff.id,
      type: "handoff.created",
      message: `Handoff created for ${priceLabel}`,
    });
    return handoff;
  });
}

export type UpdateHandoffListing = {
  mode: ListingMode;
  /** Sale price; absent when the listing is rent-only. */
  price?: string;
  /** Per-unit price; absent when the listing is sale-only. */
  rentPrice?: string;
};

/**
 * Edit the mode and prices of an open listing. Refused while a buyer holds it or a meter
 * is running, because both have already priced what they committed to.
 */
export async function updateHandoffListing(
  handoffId: string,
  input: UpdateHandoffListing,
): Promise<Handoff> {
  return getStore().mutate((db) => {
    const handoff = db.handoffs.find((candidate) => candidate.id === handoffId);
    if (!handoff) throw new AppError("NOT_FOUND", "Handoff not found", 404);
    if (handoff.status !== "OPEN") {
      throw new AppError("CONFLICT", "Only an open listing can be edited", 409);
    }

    const activeOrder = db.orders.find(
      (candidate) =>
        candidate.handoffId === handoffId &&
        (candidate.status === "AWAITING_PAYMENT" || candidate.status === "HELD"),
    );
    if (activeOrder) {
      throw new AppError(
        "CONFLICT",
        "A buyer is currently holding this listing; finish or cancel that order first",
        409,
      );
    }

    const runningMeter = db.sessions.find(
      (candidate) => candidate.handoffId === handoffId && candidate.status === "RUNNING",
    );
    if (runningMeter) {
      throw new AppError(
        "CONFLICT",
        "Stop the running meter before changing this listing",
        409,
      );
    }

    const previousSalePrice = handoff.price;
    handoff.mode = input.mode;
    delete handoff.price;
    delete handoff.rentPrice;
    if (input.price) handoff.price = input.price;
    if (input.rentPrice) handoff.rentPrice = input.rentPrice;

    // A payout invoice encodes the exact net it expects; if the sale side changed or was
    // removed, the old invoice no longer matches and must be set again.
    if (handoff.mode === "RENT" || previousSalePrice !== handoff.price) {
      delete handoff.payoutInvoice;
    }

    pushEvent(db, {
      handoffId,
      type: "handoff.updated",
      message: `Listing updated to ${handoff.mode}${handoff.price ? ` (sale ${handoff.price})` : ""}${
        handoff.rentPrice ? ` (rent ${handoff.rentPrice}/unit)` : ""
      }`,
    });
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

/**
 * Move the advertised meetup window of a demo listing. Called only for seeded
 * showcase listings whose window has passed, so a months-old demo never asks a
 * judge to meet at a date in the past.
 */
export async function updateMeetupWindow(
  handoffId: string,
  meetupStart: string,
  meetupEnd: string,
): Promise<void> {
  await getStore().mutate((db) => {
    const handoff = db.handoffs.find((candidate) => candidate.id === handoffId);
    if (!handoff) return;
    handoff.meetupStart = meetupStart;
    handoff.meetupEnd = meetupEnd;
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
