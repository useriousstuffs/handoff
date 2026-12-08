import { promises as fs } from "node:fs";
import path from "node:path";
import { createHandoff } from "../lib/domain/handoffs";
import { MAX_UPLOAD_BYTES, saveUpload } from "../lib/domain/uploads";
import { getEnv } from "../lib/env";
import { meetupWindowUtc } from "../lib/utils/time";

process.env.DATA_DIR ??= "./data";
process.env.DEMO_MODE ??= "true";
process.env.DEMO_ASSET ??= "CKB";
// A deliberately fake type script: the local rail never touches a chain, and the real
// script comes from UDT_TYPE_SCRIPT. (The all-zero hash can never match a real cell.)
process.env.UDT_TYPE_SCRIPT ??= JSON.stringify({
  code_hash: `0x${"0".repeat(64)}`,
  hash_type: "type",
  args: "0x",
});

// Prices are sized per asset so the demo loop fits inside the testnet channel:
// RUSD-scale listings are meaningless on the CKB rail (a 300 CKB channel cannot lock 2500 CKB).
const PRICES: Record<"UDT" | "CKB", [string, string, string, string]> = {
  UDT: ["0.005", "0.02", "0.04", "0.01"],
  CKB: ["0.5", "1.25", "3.4", "0.82"],
};

const asset = process.env.DEMO_ASSET === "CKB" ? "CKB" : "UDT";
const [p1, p2, p3, p4] = PRICES[asset];

// Every showcase listing supports both flows: a sale price and a cheaper per-unit rent.
const RENT_FACTOR = 0.2;
// Eight decimals, then trimmed: a 0.005 cWBTC sale rents for 0.001, which a
// two-decimal round trip would collapse to zero.
const rentFor = (sale: string) =>
  (Number(sale.replace(/,/g, "")) * RENT_FACTOR)
    .toFixed(8)
    .replace(/0+$/, "")
    .replace(/\.$/, "");

const items = [
  {
    title: "Coldcard Q Hardware Signer (Sealed)",
    description:
      "Factory-sealed Coldcard Q with tamper-evident bag intact. Bring your phone to verify serial and bag seal at the table before releasing the funds.",
    price: p1,
    location: "Blue Bottle Coffee, Mint Plaza SF",
    meetupDay: 1,
    meetupHour: 17,
    meetupHours: 2,
  },
  {
    title: "NVIDIA RTX 4090 Founders Edition 24GB",
    description:
      "Original box, 12VHPWR adapter, receipt included. Happy to run a 5-minute FurMark or port check on my compact test bench during the meetup.",
    price: p2,
    location: "Capital One Cafe, Union Square",
    meetupDay: 1,
    meetupHour: 20,
    meetupHours: 2,
  },
  {
    title: "Leica M10-R Digital Rangefinder + 35mm Summicron",
    description:
      "Clean rangefinder patch, zero sensor dust, shutter count under 4,200. Includes two batteries, charger, and leather half-case.",
    price: p3,
    location: "Sightglass Coffee, SoMa",
    meetupDay: 2,
    meetupHour: 18,
    meetupHours: 1.5,
  },
  {
    title: "iPhone 16 Pro 256GB Natural Titanium (Unlocked)",
    description:
      "Battery health 100%, AppleCare+ eligible, clean IMEI. We can verify carrier unlock and Face ID together before release.",
    price: p4,
    location: "Ferry Building South Arcade",
    meetupDay: 2,
    meetupHour: 21,
    meetupHours: 1.5,
  },
];

// Showcase photos: two per listing so the seeded data satisfies the same
// "2-6 uploaded photos" rule the API enforces for new listings.
const STUDIO_DIR = path.resolve(process.cwd(), "public/src/assets/images");
const PHOTO_SETS: Array<[string, string]> = [
  ["hardware_wallet_studio_1796314011478.jpg", "hardware_wallet_studio_1796314011478_detail.jpg"],
  ["gpu_founders_studio_1796314011144.jpg", "gpu_founders_studio_1796314011144_detail.jpg"],
  ["rangefinder_camera_studio_1796314011823.jpg", "rangefinder_camera_studio_1796314011823_detail.jpg"],
  ["titanium_smartphone_studio_1796314012084.jpg", "titanium_smartphone_studio_1796314012084_detail.jpg"],
];

async function uploadPair(names: [string, string]): Promise<string[]> {
  const urls: string[] = [];
  for (const name of names) {
    const bytes = await fs.readFile(path.join(STUDIO_DIR, name));
    if (bytes.length > MAX_UPLOAD_BYTES) continue;
    urls.push(await saveUpload(new File([bytes], name, { type: "image/jpeg" })));
  }
  return urls;
}

async function main(): Promise<void> {
  const env = getEnv();
  const dbPath = path.resolve(process.cwd(), env.dataDir, "db.json");
  await fs.rm(dbPath, { force: true });

  process.stdout.write(`seeding ${items.length} listings for ${env.demoAsset}\n`);

  for (const [index, item] of items.entries()) {
    const images = await uploadPair(PHOTO_SETS[index] ?? PHOTO_SETS[0]!);
    const window = meetupWindowUtc(item.meetupDay, item.meetupHour, item.meetupHours);
    const handoff = await createHandoff({
      ...item,
      meetupStart: window.start,
      meetupEnd: window.end,
      mode: "BOTH",
      salePrice: item.price,
      rentPrice: rentFor(item.price),
      ...(images.length > 0 ? { images } : {}),
      sellerName: "Demo seller",
    });
    process.stdout.write(
      `seeded ${handoff.id} — ${handoff.title} (sale ${handoff.price}, rent ${handoff.rentPrice}/unit ${env.demoAsset})\n`,
    );
  }
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.stack : String(error)}\n`);
  process.exit(1);
});
