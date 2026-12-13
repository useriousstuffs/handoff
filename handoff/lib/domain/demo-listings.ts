import { createHandoff, listHandoffs } from "@/lib/domain/handoffs";
import { getEnv } from "@/lib/env";
import { logger } from "@/lib/utils/logger";
import { meetupWindowUtc, isPast } from "@/lib/utils/time";
import { updateMeetupWindow } from "@/lib/db/repo";
import type { Handoff } from "@/lib/db/types";

/**
 * Showcase listings for a hosted demo.
 *
 * A serverless deployment starts with an empty writable directory, so the first
 * request would otherwise render an empty catalogue. These listings use photos that
 * ship in `public/`, so they render without any upload. They are demo data, not
 * user data: set `DEMO_AUTOSEED=false` to disable.
 */

const PHOTOS = {
  wallet: "/src/assets/images/hardware_wallet_studio_1796314011478.jpg",
  walletDetail: "/src/assets/images/hardware_wallet_studio_1796314011478_detail.jpg",
  gpu: "/src/assets/images/gpu_founders_studio_1796314011144.jpg",
  gpuDetail: "/src/assets/images/gpu_founders_studio_1796314011144_detail.jpg",
  camera: "/src/assets/images/rangefinder_camera_studio_1796314011823.jpg",
  cameraDetail: "/src/assets/images/rangefinder_camera_studio_1796314011823_detail.jpg",
  phone: "/src/assets/images/titanium_smartphone_studio_1796314012084.jpg",
  phoneDetail: "/src/assets/images/titanium_smartphone_studio_1796314012084_detail.jpg",
} as const;

// Prices are sized per rail. The UDT rail is demoed with cWBTC, whose faucet pays
// 100 tokens per request, so listings are priced in fractions of a coin.
const PRICES: Record<"CKB" | "UDT", [string, string, string, string]> = {
  UDT: ["0.005", "0.02", "0.04", "0.01"],
  CKB: ["0.5", "1.25", "3.4", "0.82"],
};

const RENT_FACTOR = 0.2;
// Eight decimals, then trimmed: a 0.005 cWBTC sale rents for 0.001, which a
// two-decimal round trip would collapse to zero.
const rentFor = (sale: string) =>
  (Number(sale.replace(/,/g, "")) * RENT_FACTOR)
    .toFixed(8)
    .replace(/0+$/, "")
    .replace(/\.$/, "");

export type DemoListing = {
  /** Stable across instances and restarts, so a shared link keeps working. */
  id: string;
  title: string;
  description: string;
  location: string;
  images: [string, string];
  /** Index into the per-asset price table. */
  price: 0 | 1 | 2 | 3;
  /** Days from today and the UTC hour the meetup opens. */
  day: number;
  hour: number;
};

const ITEMS: DemoListing[] = [
  {
    id: "ho_demo_coldcard",
    title: "Coldcard Q Hardware Signer (Sealed)",
    description:
      "Factory-sealed Coldcard Q with tamper-evident bag intact. Bring your phone to verify serial and bag seal at the table before releasing the funds.",
    location: "Blue Bottle Coffee, Mint Plaza SF",
    images: [PHOTOS.wallet, PHOTOS.walletDetail],
    price: 0,
    day: 1,
    hour: 17,
  },
  {
    id: "ho_demo_rtx4090",
    title: "NVIDIA RTX 4090 Founders Edition 24GB",
    description:
      "Original box, 12VHPWR adapter, receipt included. Happy to run a 5-minute FurMark or port check on my compact test bench during the meetup.",
    location: "Capital One Cafe, Union Square",
    images: [PHOTOS.gpu, PHOTOS.gpuDetail],
    price: 1,
    day: 1,
    hour: 20,
  },
  {
    id: "ho_demo_leica",
    title: "Leica M10-R Digital Rangefinder + 35mm Summicron",
    description:
      "Clean rangefinder patch, zero sensor dust, shutter count under 4,200. Includes two batteries, charger, and leather half-case.",
    location: "Sightglass Coffee, SoMa",
    images: [PHOTOS.camera, PHOTOS.cameraDetail],
    price: 2,
    day: 2,
    hour: 18,
  },
  {
    id: "ho_demo_iphone",
    title: "iPhone 16 Pro 256GB Natural Titanium (Unlocked)",
    description:
      "Battery health 100%, AppleCare+ eligible, clean IMEI. We can verify carrier unlock and Face ID together before release.",
    location: "Ferry Building South Arcade",
    images: [PHOTOS.phone, PHOTOS.phoneDetail],
    price: 3,
    day: 2,
    hour: 21,
  },
];

/** The showcase item behind a listing id, ignoring a restock suffix (`-2`, `-3`). */
export function demoItemFor(id: string): DemoListing | null {
  const base = id.replace(/-\d+$/, "");
  return ITEMS.find((item) => item.id === base) ?? null;
}

/**
 * A showcase listing can sit unopened for months. Its window is computed when it
 * seeds, so refresh any open demo listing whose meetup window has passed instead
 * of advertising a date in the past. Returns how many were refreshed.
 */
export async function refreshStaleMeetupWindows(listings: Handoff[]): Promise<number> {
  let refreshed = 0;
  for (const listing of listings) {
    if (listing.status !== "OPEN") continue;
    const item = demoItemFor(listing.id);
    if (!item || !isPast(listing.meetupEnd)) continue;
    const { start, end } = meetupWindowUtc(item.day, item.hour);
    await updateMeetupWindow(listing.id, start, end);
    refreshed += 1;
  }
  if (refreshed > 0) logger.info("demo.windows_refreshed", { refreshed });
  return refreshed;
}

async function seed(
  asset: "CKB" | "UDT",
  existingIds: Set<string>,
  generation: number,
): Promise<void> {
  const prices = PRICES[asset];
  for (const item of ITEMS) {
    // The first generation keeps the stable ids. A restock adds a suffix so a
    // consumed listing cannot be recreated under the same id.
    const id = generation === 1 ? item.id : `${item.id}-${generation}`;
    if (existingIds.has(id)) continue;

    const salePrice = prices[item.price];
    const { start, end } = meetupWindowUtc(item.day, item.hour);
    await createHandoff({
      id,
      title: item.title,
      description: item.description,
      mode: "BOTH",
      salePrice,
      rentPrice: rentFor(salePrice),
      meetupStart: start,
      meetupEnd: end,
      location: item.location,
      images: [...item.images],
      sellerName: "Demo seller",
    });
  }
  logger.info("demo.seeded", { listings: ITEMS.length, asset, generation });
}

let inFlight: Promise<void> | null = null;

/** Seed the showcase listings when no listing is available; concurrent calls share one run. */
export async function ensureDemoListings(): Promise<void> {
  const env = getEnv();
  if (!env.demoAutoSeed) return;

  if (inFlight) {
    await inFlight;
    return;
  }

  inFlight = (async () => {
    // A shared demo consumes listings: each release marks one SOLD. Re-seed when
    // nothing is left to click, not only when the store is completely empty.
    const listings = await listHandoffs();
    // An untouched listing keeps the window it was seeded with, so refresh any
    // that has passed before deciding whether the catalogue is still usable.
    await refreshStaleMeetupWindows(listings);
    if (listings.some((handoff) => handoff.status === "OPEN")) return;

    const existingIds = new Set(listings.map((handoff) => handoff.id));
    const seeded = listings.filter((handoff) => handoff.id.startsWith("ho_demo_")).length;
    const generation = Math.floor(seeded / ITEMS.length) + 1;
    try {
      await seed(env.demoAsset, existingIds, generation);
    } catch (error) {
      logger.error("demo.seed_failed", {
        message: error instanceof Error ? error.message : String(error),
      });
    }
  })();

  try {
    await inFlight;
  } finally {
    inFlight = null;
  }
}
