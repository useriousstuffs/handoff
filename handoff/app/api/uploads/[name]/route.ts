import { readUpload } from "@/lib/domain/uploads";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ name: string }> },
) {
  const { name } = await params;
  const file = await readUpload(name);
  if (!file) {
    return new Response("Not found", { status: 404 });
  }

  // Copy into a fresh ArrayBuffer so the body matches BodyInit typing.
  const body = new Uint8Array(file.bytes).buffer;

  return new Response(body, {
    headers: {
      "content-type": file.contentType,
      "content-length": String(file.bytes.byteLength),
      "cache-control": "public, max-age=31536000, immutable",
      "x-content-type-options": "nosniff",
    },
  });
}
