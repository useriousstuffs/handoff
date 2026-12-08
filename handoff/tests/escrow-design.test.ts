import { describe, expect, it } from "vitest";
import {
  calculateFeeBreakdown,
  createOrderForHandoff,
  feePercentLabel,
  formatMeetupWindow,
  formatUtcDateTime,
  getAssetLabel,
  getFeeBps,
  getHoldWindowHours,
  getShortVerificationCode,
  getStatePresentation,
  isMeetupInPast,
  setAssetLabel,
  setFeeBps,
  setHoldWindowHours,
  validateHandoffDraft,
} from "@/design/domain/escrow";

/**
 * The design domain is what the browser shows, so its copy and its arithmetic have to
 * match the server. These tests were previously in `design/domain/escrow.test.ts`,
 * which vitest never ran (its include glob is `tests/**`), and they had drifted from
 * the code: the asset label now accepts any ticker the deployment reports (cWBTC), not
 * only RUSD.
 */
describe("design domain", () => {
  it("accepts whatever ticker the deployment reports", () => {
    const previous = getAssetLabel();
    try {
      setAssetLabel("RUSD");
      expect(getAssetLabel()).toBe("RUSD");

      setAssetLabel("ckb");
      expect(getAssetLabel()).toBe("CKB");

      // The UDT rail is demonstrated with cWBTC, so a custom ticker must survive.
      setAssetLabel("cWBTC");
      expect(getAssetLabel()).toBe("cWBTC");

      setAssetLabel("");
      expect(getAssetLabel()).toBe("CKB");
    } finally {
      setAssetLabel(previous);
    }
  });

  it("labels amounts and hold invoices with the configured asset", () => {
    const previous = getAssetLabel();
    try {
      setAssetLabel("CKB");
      const ckbOrder = createOrderForHandoff({ id: "h-asset-ckb", priceRusd: "5" });
      expect(ckbOrder.amountRusd).toBe("5");
      expect(ckbOrder.invoice).toMatch(/^fibt1ckb5q9[0-9a-f]{32}hold$/);

      setAssetLabel("RUSD");
      const rusdOrder = createOrderForHandoff({ id: "h-asset-rusd", priceRusd: "5" });
      expect(rusdOrder.invoice).toMatch(/^fibt1rusd5q9[0-9a-f]{32}hold$/);

      const held = getStatePresentation(
        "RESERVED",
        { ...ckbOrder, status: "HELD", invoiceStatus: "Received", paymentStatus: "Inflight" },
        "5",
      );
      // Labels are read at call time, so the active ticker (RUSD here) is used.
      expect(held.primaryActionLabel).toBe("Release 5 RUSD to seller");
      expect(held.sellerSummary).not.toContain("CKB");
    } finally {
      setAssetLabel(previous);
    }
  });

  it("follows the configured hold window in state copy", () => {
    const previous = getHoldWindowHours();
    try {
      setHoldWindowHours(48);
      expect(getHoldWindowHours()).toBe(48);
      const order = createOrderForHandoff({ id: "h-hold-window", priceRusd: "5" });
      const copy = JSON.stringify([
        getStatePresentation("OPEN", order, "5", "NONE"),
        getStatePresentation("RESERVED", order, "5", "NONE"),
      ]);
      expect(copy).toContain("48h");
      expect(copy).not.toContain("24h");
    } finally {
      setHoldWindowHours(previous);
    }
  });

  it("computes the fee from the deployment basis points", () => {
    const previous = getFeeBps();
    try {
      setFeeBps(100);
      const five = calculateFeeBreakdown("5");
      expect(five.valid).toBe(true);
      expect(five.amountFormatted).toBe("5");
      expect(five.feeFormatted).toBe("0.05");
      expect(five.netFormatted).toBe("4.95");

      const thousand = calculateFeeBreakdown("1000");
      expect(thousand.amountFormatted).toBe("1,000");
      expect(thousand.feeFormatted).toBe("10");
      expect(thousand.netFormatted).toBe("990");

      // A 2% deployment must not be displayed as 1%.
      setFeeBps(200);
      expect(feePercentLabel()).toBe("2%");
      // The formatter keeps two decimals when the value is fractional and >= 0.01.
      expect(calculateFeeBreakdown("5").feeFormatted).toBe("0.10");
      expect(calculateFeeBreakdown("5").netFormatted).toBe("4.90");

      // Same expression as lib/domain/fees.ts: (amount * bps + 5000) / 10000, half-up.
      setFeeBps(50);
      expect(feePercentLabel()).toBe("0.5%");
      expect(calculateFeeBreakdown("5").feeFormatted).toBe("0.025");
    } finally {
      setFeeBps(previous);
    }
  });

  it("keeps eight-decimal precision without NaN", () => {
    const dust = calculateFeeBreakdown("0.00000001");
    expect(dust.valid).toBe(true);
    expect(dust.amountFormatted).toBe("0.00000001");
    expect(dust.feeFormatted).toBe("0");
    expect(dust.netFormatted).toBe("0.00000001");

    expect(calculateFeeBreakdown("0").valid).toBe(false);
    expect(calculateFeeBreakdown("abc").valid).toBe(false);
  });

  it("renders explicit UTC timestamps", () => {
    expect(formatUtcDateTime("2026-12-03T16:37:00.000Z")).toBe("Dec 3, 4:37 PM UTC");
    expect(
      formatMeetupWindow("2026-12-03T16:30:00.000Z", "2026-12-03T18:00:00.000Z"),
    ).toBe("Dec 3, 4:30 PM – 6:00 PM UTC");
  });

  it("validates a draft and warns about a past meetup", () => {
    const now = new Date("2026-12-03T12:00:00.000Z").getTime();
    const bad = validateHandoffDraft(
      {
        title: "",
        priceRusd: "-5",
        meetupPlace: "",
        meetupStartsAt: "2026-12-03T15:00",
        meetupEndsAt: "2026-12-03T14:00",
        description: "x".repeat(605),
      },
      now,
    );
    expect(bad.valid).toBe(false);
    expect(bad.errors.title).toBeTruthy();
    expect(bad.errors.priceRusd).toBeTruthy();
    expect(bad.errors.meetupPlace).toBeTruthy();
    expect(bad.errors.meetupEndsAt).toBeTruthy();
    expect(bad.errors.description).toBeTruthy();

    const past = validateHandoffDraft(
      {
        title: "Coldcard Q",
        priceRusd: "5",
        meetupPlace: "Blue Bottle Coffee",
        meetupStartsAt: "2026-12-01T10:00:00.000Z",
        meetupEndsAt: "2026-12-01T11:00:00.000Z",
        description: "Sealed box.",
      },
      now,
    );
    expect(past.valid).toBe(true);
    expect(past.warnings.pastMeetup).toBeTruthy();
    expect(isMeetupInPast("2026-12-01T11:00:00.000Z", now)).toBe(true);
  });

  it("maps every state and edge case without contradictions", () => {
    const previous = getAssetLabel();
    setAssetLabel("RUSD");
    try {
      const open = getStatePresentation("OPEN", null, "5");
      expect(open.tone).toBe("amber");
      expect(open.primaryActionLabel).toBe("Lock 5 RUSD");

      const order = createOrderForHandoff(
        { id: "h1", priceRusd: "5" },
        new Date("2026-12-03T12:00:00.000Z"),
      );
      const awaiting = getStatePresentation("OPEN", order, "5");
      expect(awaiting.tone).toBe("amber");
      expect(awaiting.primaryActionLabel).toBe("Pay with demo wallet");

      const held = getStatePresentation(
        "RESERVED",
        { ...order, status: "HELD", invoiceStatus: "Received", paymentStatus: "Inflight" },
        "5",
      );
      expect(held.tone).toBe("mint");
      expect(held.sellerSummary).toMatch(/Funds secured, not captured/);
      expect(held.primaryActionLabel).toBe("Release 5 RUSD to seller");
      expect(held.secondaryActionLabel).toBe("Cancel and refund");

      const released = getStatePresentation(
        "SOLD",
        { ...order, status: "RELEASED", invoiceStatus: "Paid", paymentStatus: "Success" },
        "5",
      );
      expect(released.tone).toBe("blue");
      expect(released.primaryActionLabel).toBeNull();

      const cancelled = getStatePresentation(
        "OPEN",
        { ...order, status: "CANCELLED", invoiceStatus: "Cancelled", paymentStatus: "Failed" },
        "5",
      );
      expect(cancelled.tone).toBe("neutral");
      expect(cancelled.primaryActionLabel).toBe("Create a new hold");

      const offline = getStatePresentation("RESERVED", order, "5", "RAIL_OFFLINE");
      expect(offline.tone).toBe("red");
      expect(offline.primaryActionLabel).toBe("Retry connection");

      // A failed payment must not be described as an expired hold.
      const failed = getStatePresentation("RESERVED", order, "5", "PAYMENT_FAILED");
      expect(failed.orderHeadline).toBe("The payment did not complete.");
      expect(failed.primaryActionLabel).toBe("Retry payment");
    } finally {
      setAssetLabel(previous);
    }
  });

  it("produces a deterministic 6-character verification code", () => {
    const first = getShortVerificationCode("h-coldcard-5", "ord_123");
    const again = getShortVerificationCode("h-coldcard-5", "ord_123");
    const other = getShortVerificationCode("h-coldcard-5", "ord_456");
    expect(first).toHaveLength(6);
    expect(first).toBe(again);
    expect(first).not.toBe(other);
    expect(first).toMatch(/^[A-Z0-9]{6}$/);
  });
});
