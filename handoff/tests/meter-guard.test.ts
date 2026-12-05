import { describe, expect, it } from "vitest";
import {
  MAX_SESSION_SHARE_PERCENT,
  activeTickCount,
  capWithinGuard,
} from "@/lib/domain/sessions";
import type { Session } from "@/lib/db/types";

const base: Session = {
  id: "ses_guard",
  handoffId: "ho_guard",
  channelId: "0x01",
  targetPubkey: "0x02",
  status: "RUNNING",
  tickAmount: "0x5f5e100",
  maxTicks: 4,
  ticks: [],
  spent: "0x0",
  createdAt: "2026-12-05T09:00:00.000Z",
};

const tick = (status: string, hash: string) => ({
  paymentHash: hash,
  amount: "0x5f5e100",
  status: status as never,
  at: "2026-12-05T09:01:00.000Z",
});

describe("meter spend guard", () => {
  it("counts succeeded and in-flight ticks, but not failed ones", () => {
    const session: Session = {
      ...base,
      ticks: [
        tick("Success", "0xa1"),
        tick("Inflight", "0xa2"),
        tick("Failed", "0xa3"),
      ],
    };
    expect(activeTickCount(session)).toBe(2);
  });

  it("accepts a cap up to the share limit and rejects anything above it", () => {
    const local = 100n * 10n ** 8n; // 100 CKB
    // 25% of 100 CKB is the most a session may authorise.
    expect(capWithinGuard(25n * 10n ** 8n, local)).toBe(true);
    expect(capWithinGuard(25n * 10n ** 8n + 1n, local)).toBe(false);
    // A tiny cap on an empty channel is still refused: there is nothing to spend.
    expect(capWithinGuard(1n, 0n)).toBe(false);
    expect(capWithinGuard(0n, local)).toBe(false);
  });

  it("keeps the documented share at or below a quarter of the channel", () => {
    expect(MAX_SESSION_SHARE_PERCENT).toBeLessThanOrEqual(25);
  });
});
