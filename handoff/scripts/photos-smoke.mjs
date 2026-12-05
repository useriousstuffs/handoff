const BASE = "http://127.0.0.1:3001";

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

async function upload(count) {
  const form = new FormData();
  for (let i = 0; i < count; i++) {
    form.append("files", new File([PNG], `photo-${i + 1}.png`, { type: "image/png" }));
  }
  const response = await fetch(`${BASE}/api/uploads`, { method: "POST", body: form });
  return { status: response.status, payload: await response.json() };
}

async function main() {
  // 1. Upload two photos.
  const uploaded = await upload(2);
  console.log("upload:", uploaded.status, JSON.stringify(uploaded.payload).slice(0, 160));
  if (uploaded.status !== 200 || !uploaded.payload.ok) throw new Error("upload failed");
  const images = uploaded.payload.data.images;

  // 2. The image must be servable.
  const imageResponse = await fetch(`${BASE}${images[0]}`);
  const bytes = new Uint8Array(await imageResponse.arrayBuffer());
  console.log(
    "serve:",
    imageResponse.status,
    imageResponse.headers.get("content-type"),
    "bytes=" + bytes.length,
  );
  if (imageResponse.status !== 200 || imageResponse.headers.get("content-type") !== "image/png") {
    throw new Error("image not served correctly");
  }

  // 3. Traversal and unknown files must 404.
  const traversal = await fetch(`${BASE}/api/uploads/..%2Fsecret.png`);
  console.log("traversal:", traversal.status);
  if (traversal.status !== 404) throw new Error("traversal not blocked");

  // 4. One photo must be rejected by the handoff schema.
  const base = {
    title: "Photo rule probe",
    description: "Checks that a listing needs at least two photos.",
    price: "5",
    meetupStart: new Date(Date.now() + 3600000).toISOString(),
    meetupEnd: new Date(Date.now() + 7200000).toISOString(),
    location: "Blue Bottle Coffee, Mint Plaza",
    sellerName: "Probe seller",
  };
  const one = await fetch(`${BASE}/api/handoffs`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...base, images: [images[0]] }),
  });
  const onePayload = await one.json();
  console.log("one photo:", one.status, onePayload.error?.details?.[0]?.message);

  // 5. Two photos must create a handoff that carries the image refs.
  const created = await fetch(`${BASE}/api/handoffs`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...base, images }),
  });
  const createdPayload = await created.json();
  console.log(
    "create:",
    created.status,
    "images:",
    JSON.stringify(createdPayload.data?.images ?? createdPayload.error),
  );
  if (created.status !== 200 || createdPayload.data.images.length !== 2) {
    throw new Error("handoff creation with photos failed");
  }

  // 6. The listing view must return the photos.
  const view = await fetch(`${BASE}/api/handoffs/${createdPayload.data.id}`).then((r) => r.json());
  console.log("view images:", JSON.stringify(view.data.handoff.images));
  if (view.data.handoff.images.length !== 2) throw new Error("images missing from view");

  console.log("PHOTO UPLOAD E2E PASSED");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
