import { randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { getEnv } from "@/lib/env";
import { AppError } from "@/lib/http/errors";
import { assertServerOnly } from "@/lib/utils/server-guard";

assertServerOnly("lib/domain/uploads");

export const MIN_HANDOFF_IMAGES = 2;
export const MAX_HANDOFF_IMAGES = 6;
export const MAX_UPLOAD_FILES = 6;
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
export const MAX_UPLOAD_TOTAL_BYTES = 12 * 1024 * 1024;

export const ALLOWED_UPLOAD_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export type AllowedUploadType = (typeof ALLOWED_UPLOAD_TYPES)[number];

const EXTENSIONS: Record<AllowedUploadType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

const CONTENT_TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

export const UPLOAD_URL_PREFIX = "/api/uploads/";
const UPLOAD_NAME_PATTERN = /^[a-z0-9-]+\.(jpg|png|webp)$/;

/** Photos shipped in `public/`; demo listings use these so a fresh instance has images. */
export const BUNDLED_IMAGE_PREFIX = "/src/assets/images/";
const BUNDLED_NAME_PATTERN = /^[a-z0-9_-]+\.(jpg|png|webp)$/i;

/**
 * A listing photo is either an uploaded file served by `/api/uploads/:name` or a
 * bundled image under `/src/assets/images/`. Both are app-relative paths, and both
 * patterns reject `..`, slashes and any other extension.
 */
export function isListingPhotoUrl(value: string): boolean {
  if (value.startsWith(UPLOAD_URL_PREFIX)) {
    return UPLOAD_NAME_PATTERN.test(value.slice(UPLOAD_URL_PREFIX.length));
  }
  if (value.startsWith(BUNDLED_IMAGE_PREFIX)) {
    return BUNDLED_NAME_PATTERN.test(value.slice(BUNDLED_IMAGE_PREFIX.length));
  }
  return false;
}

function ascii(bytes: Uint8Array, offset: number, length: number): string {
  return String.fromCharCode(...bytes.slice(offset, offset + length));
}

export function sniffImageType(bytes: Uint8Array): AllowedUploadType | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }
  if (bytes.length >= 12 && ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WEBP") {
    return "image/webp";
  }
  return null;
}

export function uploadDirectory(): string {
  // turbopackIgnore keeps the build trace scoped instead of tracing the whole project.
  return path.join(
    path.resolve(/* turbopackIgnore: true */ process.cwd(), getEnv().dataDir),
    "uploads",
  );
}

export function isUploadUrl(value: string): boolean {
  if (!value.startsWith(UPLOAD_URL_PREFIX)) return false;
  return UPLOAD_NAME_PATTERN.test(value.slice(UPLOAD_URL_PREFIX.length));
}

export async function saveUpload(file: File): Promise<string> {
  const declared = file.type as AllowedUploadType;
  if (!ALLOWED_UPLOAD_TYPES.includes(declared)) {
    throw new AppError("VALIDATION_ERROR", "Photos must be JPEG, PNG or WebP.", 400);
  }
  if (file.size === 0) {
    throw new AppError("VALIDATION_ERROR", "One of the photos is empty.", 400);
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new AppError("VALIDATION_ERROR", "Each photo must be 5 MB or smaller.", 413);
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const sniffed = sniffImageType(bytes);
  if (!sniffed || sniffed !== declared) {
    throw new AppError("VALIDATION_ERROR", "One of the files is not a valid image.", 400);
  }

  const name = `${randomUUID()}.${EXTENSIONS[sniffed]}`;
  const directory = uploadDirectory();
  await fs.mkdir(directory, { recursive: true });
  await fs.writeFile(path.join(directory, name), bytes);
  return `${UPLOAD_URL_PREFIX}${name}`;
}

export async function readUpload(
  name: string,
): Promise<{ bytes: Uint8Array; contentType: string } | null> {
  if (!UPLOAD_NAME_PATTERN.test(name)) return null;
  const extension = name.split(".").pop() ?? "";
  const contentType = CONTENT_TYPES[extension];
  if (!contentType) return null;

  try {
    const bytes = await fs.readFile(path.join(uploadDirectory(), name));
    return { bytes: new Uint8Array(bytes), contentType };
  } catch {
    return null;
  }
}
