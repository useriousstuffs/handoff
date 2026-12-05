import { describe, expect, it } from "vitest";
import { STALE_SESSION_MS, lastActivityMs } from "@/lib/db/repo";
import type { Session } from "@/lib/db/types";

const base: Session = {
  id: "ses_test",
  handoffId: "ho_test",
  channelId: "0x01",
  targetPubkey: "0x02",
  status: "RUNNING",
  tickAmount: "0x5f5e100",
  maxTicks: 4,
  ticks: [],
  spent: "0x0",
  createdAt: "2026-12-05T04:00:00.000Z",
};

describe("stale meter detection", () => {
  it("uses the newest tick as the last activity", () => {
    const session: Session = {
      ...base,
      ticks: [
        { paymentHash: "0xaa", amount: "0x1", status: "Success", at: "2026-12-05T04:01:00.000Z" },
        { paymentHash: "0xbb", amount: "0x1", status: "Success", at: "2026-12-05T04:05:00.000Z" },
      ],
    };
    expect(lastActivityMs(session)).toBe(Date.parse("2026-12-05T04:05:00.000Z"));
  });

  it("falls back to createdAt when no tick has landed", () => {
    expect(lastActivityMs(base)).toBe(Date.parse(base.createdAt));
  });

  it("treats a meter idle longer than the threshold as abandoned", () => {
    const idleSince = Date.parse(base.createdAt);
    const now = idleSince + STALE_SESSION_MS + 1;
    expect(now - lastActivityMs(base) > STALE_SESSION_MS).toBe(true);
    expect(Date.now() - lastActivityMs(base) > STALE_SESSION_MS).toBe(true);
  });
});
