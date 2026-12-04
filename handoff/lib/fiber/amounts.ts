import { createHash, randomBytes } from "node:crypto";
import type { Hex } from "./types";

export const ASSET_DECIMALS = 8;

export function parseUnits(value: string, decimals = ASSET_DECIMALS): bigint {
  const trimmed = value.trim();
  if (!/^\d+(\.\d+)?$/.test(trimmed)) {
    throw new Error("Amount must be a positive decimal number");
  }

  const [integerPart = "0", fractionPart = ""] = trimmed.split(".");
  if (fractionPart.length > decimals) {
    throw new Error(`Amount supports at most ${decimals} decimal places`);
  }

  const normalizedFraction = (fractionPart + "0".repeat(decimals)).slice(0, decimals);
  return BigInt(integerPart) * 10n ** BigInt(decimals) + BigInt(normalizedFraction || "0");
}

export function formatUnits(
  value: bigint,
  decimals = ASSET_DECIMALS,
  maxFractionDigits = 4,
): string {
  const negative = value < 0n;
  const absolute = negative ? -value : value;
  const base = 10n ** BigInt(decimals);
  const whole = absolute / base;
  const fraction = absolute % base;
  const fractionText = fraction
    .toString()
    .padStart(decimals, "0")
    .slice(0, maxFractionDigits)
    .replace(/0+$/, "");

  return `${negative ? "-" : ""}${whole.toString()}${fractionText ? `.${fractionText}` : ""}`;
}

export function toHexQuantity(value: bigint): Hex {
  if (value < 0n) throw new Error("Negative quantities are not supported");
  return `0x${value.toString(16)}`;
}

export function fromHexQuantity(value: string): bigint {
  if (!/^0x[0-9a-fA-F]+$/.test(value)) {
    throw new Error(`Invalid hex quantity: ${value}`);
  }
  return BigInt(value);
}

export function sha256Hex(input: Hex | string): Hex {
  const raw = input.startsWith("0x") ? input.slice(2) : input;
  if (!/^[0-9a-fA-F]{64}$/.test(raw)) {
    throw new Error("sha256 input must be 32 bytes of hex");
  }
  return `0x${createHash("sha256").update(Buffer.from(raw, "hex")).digest("hex")}`;
}

export function randomPreimage(): Hex {
  return `0x${randomBytes(32).toString("hex")}`;
}

export function randomHash(): Hex {
  return `0x${randomBytes(32).toString("hex")}`;
}

export function shortHex(value: string, head = 10, tail = 8): string {
  if (value.length <= head + tail + 1) return value;
  return `${value.slice(0, head)}…${value.slice(-tail)}`;
}
