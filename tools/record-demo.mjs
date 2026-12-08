// Records the Handoff demo by driving the real product with Playwright.
//
// The screen part of an "AI demo video" is normally a scripted capture like this one:
// deterministic, repeatable, and impossible to fake. Narration is recorded separately
// (or read from the generated captions.srt), so the footage always shows the real app.
//
// Requirements:
//   npm i -D playwright          # or point PLAYWRIGHT_PKG at an installed copy
//   npx playwright install chromium
// Run against the two local instances:
//   node tools/record-demo.mjs
// Env: CKB_BASE (default http://127.0.0.1:3000), UDT_BASE (http://127.0.0.1:3001),
//      OUT_DIR (./demo-video), CHROME_PATH (optional), PLAYWRIGHT_PKG (optional)
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

// CJS interop: Playwright ships CommonJS; resolve it from the project or an installed copy.
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PKG || "playwright");

const CKB = process.env.CKB_BASE || "http://127.0.0.1:3000";
const UDT = process.env.UDT_BASE || "http://127.0.0.1:3001";
const OUT = path.resolve(process.env.OUT_DIR || "demo-video");
const VIEWPORT = { width: 1600, height: 900 };

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const beats = [];
let startedAt = 0;

function stamp() {
  const seconds = (Date.now() - startedAt) / 1000;
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${(seconds % 60)
    .toFixed(3)
    .padStart(6, "0")}`;
}

async function caption(page, text) {
  beats.push({ at: stamp(), text });
  await page.evaluate((value) => {
    let el = document.getElementById("demo-caption");
    if (!el) {
      el = document.createElement("div");
      el.id = "demo-caption";
      el.style.cssText = [
        "position:fixed",
        "left:32px",
        "bottom:28px",
        "z-index:2147483647",
        "max-width:820px",
        "padding:14px 20px",
        "border-radius:14px",
        "background:rgba(24,24,24,0.92)",
        "color:#F5F5F5",
        "font:600 20px/1.35 system-ui,sans-serif",
        "box-shadow:0 8px 28px rgba(0,0,0,0.35)",
        "pointer-events:none",
      ].join(";");
      document.body.appendChild(el);
    }
    el.textContent = value;
  }, text);
}

/**
 * Open a listing by clicking its card. The listing is looked up through the API
 * first, because a text match like /open/ also hits the status filter chips.
 */
async function openListing(page, base) {
  const response = await fetch(`${base}/api/handoffs`);
  const payload = await response.json();
  // Cheapest listing: smaller amounts settle fastest and look the same on camera.
  const item = (payload?.data?.handoffs ?? [])
    .filter((handoff) => handoff.status === "OPEN")
    .sort((a, b) => Number(String(a.price).replace(/,/g, "")) - Number(String(b.price).replace(/,/g, "")))[0];
  if (!item) throw new Error(`no OPEN listing on ${base}`);

  const title = item.title.slice(0, 24).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const card = page.getByRole("button", { name: new RegExp(title, "i") }).first();
  if (await card.count()) {
    await card.click().catch(() => undefined);
    await page.waitForURL("**/h/**", { timeout: 10000 }).catch(() => undefined);
  }
  if (!page.url().includes("/h/")) {
    await page.goto(`${base}/h/${item.id}`, { waitUntil: "networkidle" });
  }
  return item;
}

/**
 * Pay, then keep nudging the receipt until it shows "Funds secured". Settlement is
 * asynchronous, so the UI may still read "Awaiting" for a few seconds.
 */
async function payAndSecure(page, base) {
  await ensurePeer();
  await page.getByRole("button", { name: /^Pay with demo wallet/ }).first().click();
  for (let attempt = 0; attempt < 15; attempt++) {
    await sleep(1000);
    if (await page.getByText(/Funds secured/i).first().isVisible().catch(() => false)) return;
    // The receipt does not poll on its own: read the order id, sync it server-side,
    // then reload so the page reflects the settled state.
    const text = await page.locator("body").innerText().catch(() => "");
    const match = text.match(/Order:s*(ord_[a-z0-9]+)/i);
    if (match) {
      await fetch(`${base}/api/orders/${match[1]}/sync`, { method: "POST" }).catch(() => undefined);
      await page.reload({ waitUntil: "networkidle" }).catch(() => undefined);
      await sleep(700);
    }
  }
  await page.getByText(/Funds secured/i).first().waitFor({ timeout: 15000 });
}


const PAYER_RPC = process.env.PAYER_RPC || "http://127.0.0.1:8237";
const ESCROW_PUBKEY =
  process.env.ESCROW_PUBKEY ||
  "02bb8f260c127f1d58117cfe2fa13de73e8faa4b78d9bd97c0673d9492d5b2c069";

/**
 * The local pair drops idle peer sessions, and a payment sent over a stale session
 * sits Inflight forever. Reconnecting right before paying keeps the take reliable.
 */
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
  await sleep(1500);
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({
    headless: true,
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
  });
  const context = await browser.newContext({
    viewport: VIEWPORT,
    recordVideo: { dir: OUT, size: VIEWPORT },
  });
  const page = await context.newPage();
  startedAt = Date.now();

  // 1. Landing
  await page.goto(`${CKB}/`, { waitUntil: "networkidle" });
  await caption(page, "Handoff — escrow and renting for in-person trades, on Fiber (CKB testnet)");
  await sleep(3500);

  // 2. Buyer opens a listing
  await openListing(page, CKB);
  await page.waitForLoadState("networkidle");
  await caption(page, "The buyer opens the seller's link and checks the terms");
  await sleep(2500);

  // 3. Lock + pay
  await page.getByRole("button", { name: /^Lock / }).first().click();
  await page
    .getByRole("button", { name: /^Pay with demo wallet/ })
    .first()
    .waitFor({ timeout: 30000 });
  await caption(page, "Funds are locked in a Fiber hold invoice — reserved, not sent");
  await payAndSecure(page, CKB);
  await sleep(3000);

  // 4. Release
  await caption(page, "After inspecting in person, the buyer releases — settlement is final in seconds");
  await page.getByRole("button", { name: /^Release / }).first().click();
  await page.getByRole("button", { name: /Yes, release funds now/i }).first().click();
  await page.getByText(/Settlement complete/i).first().waitFor({ timeout: 30000 });
  await sleep(3000);

  // 5. Token rail
  await page.goto(`${UDT}/`, { waitUntil: "networkidle" });
  await caption(page, "Same product, token rail: testnet cWBTC is a UDT on Fiber");
  await sleep(3000);
  await openListing(page, UDT);
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: /^Lock / }).first().click();
  await payAndSecure(page, UDT);
  await caption(page, "The hold invoice carries the token's type script — escrow settles in cWBTC");
  await sleep(2500);

  // 6. Meter mode
  await page.goto(`${CKB}/rent`, { waitUntil: "networkidle" });
  await caption(page, "Renting: the renter authorises units and pays per unit");
  await sleep(2000);
  await openListing(page, CKB);
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: /^Start meter$/ }).first().click();
  await caption(page, "Each tick is one invoice-free keysend payment, capped on the server");
  await sleep(11000);
  await page
    .getByRole("button", { name: /^Stop meter$/ })
    .first()
    .click()
    .catch(() => {});
  await sleep(2000);

  // 7. Wallet identity
  await page.goto(`${CKB}/`, { waitUntil: "networkidle" });
  await caption(page, "Buyer identity: connect JoyID, OKX or UniSat through the CCC connector");
  await page.getByRole("button", { name: /Connect wallet/i }).first().click();
  await sleep(3000);

  await context.close();
  await browser.close();

  const videos = fs
    .readdirSync(OUT)
    .filter((file) => file.endsWith(".webm"))
    .map((file) => ({ file, time: fs.statSync(path.join(OUT, file)).mtimeMs }))
    .sort((a, b) => b.time - a.time);
  const target = path.join(OUT, "handoff-demo.webm");
  if (videos[0]) fs.renameSync(path.join(OUT, videos[0].file), target);

  const srt = beats
    .map((beat, index) => {
      const [min, sec] = beat.at.split(":");
      const startMs = Number(min) * 60000 + Number(sec) * 1000;
      const fmt = (ms) => {
        const h = String(Math.floor(ms / 3600000)).padStart(2, "0");
        const m = String(Math.floor((ms % 3600000) / 60000)).padStart(2, "0");
        const s = String(Math.floor((ms % 60000) / 1000)).padStart(2, "0");
        return `${h}:${m}:${s},000`;
      };
      return `${index + 1}\n${fmt(startMs)} --> ${fmt(startMs + 4000)}\n${beat.text}\n`;
    })
    .join("\n");

  fs.writeFileSync(path.join(OUT, "captions.srt"), srt, "utf8");
  fs.writeFileSync(path.join(OUT, "beats.json"), JSON.stringify(beats, null, 2), "utf8");
  console.log(JSON.stringify({ video: target, captions: path.join(OUT, "captions.srt") }, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

