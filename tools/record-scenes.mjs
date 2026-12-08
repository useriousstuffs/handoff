// Records the six scenes of the 3-minute demo, one file each, then hands them to
// tools/build-demo-video.mjs which muxes the narration and concatenates.
//
//   node tools/record-scenes.mjs          # -> demo-video/scenes/scene1..6.webm
//
// Requires Playwright (see tools/record-demo.mjs header) and both local instances.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PKG || "playwright");

const CKB = process.env.CKB_BASE || "http://127.0.0.1:3000";
const UDT = process.env.UDT_BASE || "http://127.0.0.1:3001";
const PAYER_RPC = process.env.PAYER_RPC || "http://127.0.0.1:8237";
const ESCROW_PUBKEY =
  process.env.ESCROW_PUBKEY ||
  "02bb8f260c127f1d58117cfe2fa13de73e8faa4b78d9bd97c0673d9492d5b2c069";
const OUT = path.resolve(process.env.OUT_DIR || "demo-video");
const SCENES = path.join(OUT, "scenes");
const VIEWPORT = { width: 1600, height: 900 };

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function api(base, path, method = "GET", body) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: body ? { "content-type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  return response.json();
}

/** The local pair drops idle peer sessions; reconnect before any payment. */
async function ensurePeer() {
  await fetch(PAYER_RPC, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "connect_peer",
      params: [{ address: "/ip4/127.0.0.1/tcp/8228", pubkey: ESCROW_PUBKEY }],
    }),
  }).catch(() => undefined);
  await sleep(1200);
}

async function openListing(page, base, title) {
  const payload = await api(base, "/api/handoffs");
  const open = (payload?.data?.handoffs ?? [])
    .filter((handoff) => handoff.status === "OPEN")
    .sort((a, b) => Number(String(a.price).replace(/,/g, "")) - Number(String(b.price).replace(/,/g, "")));
  const item = title ? open.find((handoff) => handoff.title === title) ?? open[0] : open[0];
  if (!item) throw new Error(`no OPEN listing on ${base}`);
  const pattern = item.title.slice(0, 24).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const card = page.getByRole("button", { name: new RegExp(pattern, "i") }).first();
  if (await card.count()) {
    await card.click().catch(() => undefined);
    await page.waitForURL("**/h/**", { timeout: 10000 }).catch(() => undefined);
  }
  if (!page.url().includes("/h/")) {
    await page.goto(`${base}/h/${item.id}`, { waitUntil: "networkidle" });
  }
  return item;
}

/** Pay from the UI, nudging the server and reloading until the receipt says HELD. */
async function payAndSecure(page, base) {
  await ensurePeer();
  await page.getByRole("button", { name: /^Pay with demo wallet/ }).first().click();
  for (let attempt = 0; attempt < 15; attempt++) {
    await sleep(900);
    if (await page.getByText(/Funds secured/i).first().isVisible().catch(() => false)) return;
    const text = await page.locator("body").innerText().catch(() => "");
    const match = text.match(/Order:\s*(ord_[a-z0-9]+)/i);
    if (match) {
      await fetch(`${base}/api/orders/${match[1]}/sync`, { method: "POST" }).catch(() => undefined);
      await page.reload({ waitUntil: "networkidle" }).catch(() => undefined);
    }
  }
  await page.getByText(/Funds secured/i).first().waitFor({ timeout: 15000 });
}

/** Stage a HELD order through the API so the take only shows the click that matters. */
async function stageHeldOrder(base) {
  const payload = await api(base, "/api/handoffs");
  const item = (payload?.data?.handoffs ?? [])
    .filter((handoff) => handoff.status === "OPEN")
    .sort((a, b) => Number(String(a.price).replace(/,/g, "")) - Number(String(b.price).replace(/,/g, "")))[0];
  if (!item) throw new Error(`no OPEN listing on ${base}`);
  const order = await api(base, `/api/handoffs/${item.id}/orders`, "POST", { buyerLabel: "Demo buyer" });
  await ensurePeer();
  await api(base, `/api/orders/${order.data.id}/pay`, "POST");
  for (let attempt = 0; attempt < 15; attempt++) {
    const synced = await api(base, `/api/orders/${order.data.id}/sync`, "POST");
    if (synced?.data?.status === "HELD") return { handoffId: item.id, orderId: order.data.id };
    await sleep(900);
  }
  throw new Error("order never reached HELD");
}

async function scene(browser, name, run) {
  const context = await browser.newContext({
    viewport: VIEWPORT,
    recordVideo: { dir: SCENES, size: VIEWPORT },
  });
  const page = await context.newPage();
  try {
    await run(page);
  } finally {
    await context.close();
    const files = fs
      .readdirSync(SCENES)
      .filter((file) => file.endsWith(".webm"))
      .map((file) => ({ file, time: fs.statSync(path.join(SCENES, file)).mtimeMs }))
      .sort((a, b) => b.time - a.time);
    if (files[0]) fs.renameSync(path.join(SCENES, files[0].file), path.join(SCENES, `${name}.webm`));
  }
}

async function main() {
  fs.rmSync(SCENES, { recursive: true, force: true });
  fs.mkdirSync(SCENES, { recursive: true });
  const browser = await chromium.launch({
    headless: true,
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
  });

  // 1 — know-how first: the model in three steps (30 s)
  await scene(browser, "scene1", async (page) => {
    await page.goto(`${CKB}/`, { waitUntil: "networkidle" });
    await sleep(1200);
    for (const tab of ["Lock", "Inspect", "Release", "Meter"]) {
      await page.getByRole("tab", { name: new RegExp(`${tab}$`, "i") }).first().click({ timeout: 4000 }).catch(() => undefined);
      await sleep(3500);
    }
    await page.mouse.wheel(0, 900);
    await sleep(5000);
    await page.mouse.wheel(0, 600);
    await sleep(5000);
    await page.mouse.wheel(0, -1200);
    await sleep(3000);
  });

  // 2 — seller creates the listing that the rest of the video uses (30 s)
  let listingId = "";
  await scene(browser, "scene2", async (page) => {
    await page.goto(`${CKB}/sell`, { waitUntil: "networkidle" });
    await sleep(1500);
    await page.locator("#sell-item").pressSequentially("Leica M10-R — video demo", { delay: 55 });
    await sleep(1500);
    await page.getByRole("radio", { name: /sell or rent/i }).first().click();
    await sleep(2000);
    await page.locator("#sell-price").fill("0.5");
    await sleep(1800);
    await page.locator("#sell-rent-price").fill("0.1");
    await sleep(1800);
    await page.locator("#sell-place").fill("Sightglass Coffee, SoMa");
    await page
      .locator("#sell-description")
      .fill("Clean rangefinder, two batteries, leather half case. Inspect before release.");
    await sleep(1500);
    const images = path.resolve("handoff/public/src/assets/images");
    await page.locator("#sell-photos").setInputFiles([
      { name: "front.jpg", mimeType: "image/jpeg", buffer: fs.readFileSync(path.join(images, "rangefinder_camera_studio_1796314011823.jpg")) },
      { name: "detail.jpg", mimeType: "image/jpeg", buffer: fs.readFileSync(path.join(images, "rangefinder_camera_studio_1796314011823_detail.jpg")) },
    ]);
    await sleep(4500);
    await page.mouse.wheel(0, 600);
    await sleep(3500);
    await page.mouse.wheel(0, -400);
    await sleep(1500);
    await page.getByRole("button", { name: /Create handoff link/i }).first().click();
    await page.getByText(/Handoff link ready/i).first().waitFor({ timeout: 45000 });
    const listed = await api(CKB, "/api/handoffs");
    const created = (listed?.data?.handoffs ?? []).find((h) => h.title === "Leica M10-R — video demo");
    listingId = created?.id ?? "";
    if (!listingId) throw new Error("created listing not found through the API");
    await sleep(6000);
  });

  // 3 — the buyer opens that exact link, locks and pays (33 s)
  await scene(browser, "scene3", async (page) => {
    await page.goto(`${CKB}/h/${listingId}`, { waitUntil: "networkidle" });
    await sleep(3000);
    await page.mouse.wheel(0, 400);
    await sleep(2500);
    await page.mouse.wheel(0, -400);
    await sleep(1500);
    await page.getByRole("button", { name: /^Lock / }).first().click();
    await page
      .getByRole("button", { name: /^Pay with demo wallet/ })
      .first()
      .waitFor({ timeout: 30000 });
    await sleep(3500);
    await payAndSecure(page, CKB);
    await sleep(8000);
    await page.mouse.wheel(0, 500);
    await sleep(4000);
    await page.mouse.wheel(0, 400);
    await sleep(4000);
  });

  // 4 — how it uses Fiber, on this order (28 s)
  await scene(browser, "scene4", async (page) => {
    await page.goto(`${CKB}/h/${listingId}`, { waitUntil: "networkidle" });
    await sleep(1500);
    await page.getByRole("button", { name: /Under the hood/i }).first().click().catch(() => undefined);
    await sleep(7000);
    await page.mouse.wheel(0, 700);
    await sleep(6000);
    await page.goto(`${CKB}/matrix`, { waitUntil: "networkidle" });
    await sleep(5000);
    await page.mouse.wheel(0, 800);
    await sleep(5000);
  });

  // 5 — release settles, and the seller's payout invoice is paid (32 s)
  await scene(browser, "scene5", async (page) => {
    await page.goto(`${CKB}/h/${listingId}`, { waitUntil: "networkidle" });
    await sleep(3000);
    await page.getByRole("button", { name: /^Release / }).first().click();
    await page.getByRole("button", { name: /Yes, release funds now/i }).first().click();
    await page.getByText(/Settlement complete/i).first().waitFor({ timeout: 30000 });
    await sleep(6000);
    await page.getByRole("button", { name: /Seller copy/i }).first().click().catch(() => undefined);
    await sleep(2500);
    await page.mouse.wheel(0, 900);
    await sleep(5000);
    await page.mouse.wheel(0, 300);
    await sleep(6000);
  });

  // 6 — renting + wallet identity (26 s)
  await scene(browser, "scene6", async (page) => {
    await page.goto(`${CKB}/rent`, { waitUntil: "networkidle" });
    await sleep(2000);
    await openListing(page, CKB);
    await page.getByRole("button", { name: /^Start meter$/ }).first().click();
    await sleep(9000);
    await page.getByRole("button", { name: /^Stop meter$/ }).first().click().catch(() => undefined);
    await sleep(2500);
    await page.goto(`${CKB}/`, { waitUntil: "networkidle" });
    await sleep(1500);
    await page.getByRole("button", { name: /Connect wallet/i }).first().click();
    await sleep(4000);
  });

  await browser.close();
  const recorded = fs.readdirSync(SCENES).filter((file) => file.endsWith(".webm")).sort();
  console.log(JSON.stringify({ scenes: recorded, listingId, payoutInvoice, dir: SCENES }, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
