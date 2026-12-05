import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  isUploadUrl,
  readUpload,
  saveUpload,
  sniffImageType,
} from "@/lib/domain/uploads";

const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
const WEBP = Uint8Array.from([
  ...Buffer.from("RIFF"),
  0x24, 0x00, 0x00, 0x00,
  ...Buffer.from("WEBPVP8 "),
]);

let dataDir: string;

beforeAll(async () => {
  dataDir = await fs.mkdtemp(path.join(os.tmpdir(), "handoff-uploads-"));
  process.env.DATA_DIR = dataDir;
});

afterAll(async () => {
  await fs.rm(dataDir, { recursive: true, force: true });
});

describe("sniffImageType", () => {
  it("recognises jpeg, png and webp signatures", () => {
    expect(sniffImageType(PNG)).toBe("image/png");
    expect(sniffImageType(JPEG)).toBe("image/jpeg");
    expect(sniffImageType(WEBP)).toBe("image/webp");
  });

  it("rejects non-image bytes", () => {
    expect(sniffImageType(Uint8Array.from([0x3c, 0x68, 0x74, 0x6d, 0x6c]))).toBeNull();
  });
});

describe("saveUpload", () => {
  it("stores a valid png and returns a servable url", async () => {
    const file = new File([PNG], "photo.png", { type: "image/png" });
    const url = await saveUpload(file);
    expect(url).toMatch(/^\/api\/uploads\/[a-z0-9-]+\.png$/);

    const name = url.split("/").pop() as string;
    const stored = await readUpload(name);
    expect(stored?.contentType).toBe("image/png");
    expect(stored?.bytes.byteLength).toBe(PNG.byteLength);
  });

  it("rejects a declared type that does not match the bytes", async () => {
    const file = new File([PNG], "photo.jpg", { type: "image/jpeg" });
    await expect(saveUpload(file)).rejects.toThrow(/valid image/i);
  });

  it("rejects unsupported types and empty files", async () => {
    await expect(
      saveUpload(new File(["text"], "note.txt", { type: "text/plain" })),
    ).rejects.toThrow(/JPEG, PNG or WebP/i);
    await expect(saveUpload(new File([], "empty.png", { type: "image/png" }))).rejects.toThrow(
      /empty/i,
    );
  });

  it("rejects files larger than 5 MB", async () => {
    const big = new Uint8Array(5 * 1024 * 1024 + 1);
    big.set(PNG);
    await expect(saveUpload(new File([big], "big.png", { type: "image/png" }))).rejects.toThrow(
      /5 MB/i,
    );
  });
});

describe("isUploadUrl", () => {
  it("accepts generated upload urls", () => {
    expect(isUploadUrl("/api/uploads/3f7a2c9e-1b2d-4c5e-8f90-abcdef123456.png")).toBe(true);
    expect(isUploadUrl("/api/uploads/photo-1.webp")).toBe(true);
  });

  it("rejects traversal, external paths and other extensions", () => {
    expect(isUploadUrl("/api/uploads/../secret.png")).toBe(false);
    expect(isUploadUrl("/api/uploads/photo.gif")).toBe(false);
    expect(isUploadUrl("/src/assets/images/photo.jpg")).toBe(false);
    expect(isUploadUrl("https://example.com/photo.png")).toBe(false);
  });
});
