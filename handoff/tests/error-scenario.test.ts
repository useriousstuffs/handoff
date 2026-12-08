import { describe, expect, it } from "vitest";
import { DesignApiError, designErrorMessage, errorScenarioFor } from "@/design/state/api";

const err = (code: string, message = "boom") => new DesignApiError(code, message);

describe("errorScenarioFor — the UI must not blame the wrong thing", () => {
  it("treats a browser/API failure as the service being offline, not the Fiber node", () => {
    expect(errorScenarioFor(err("NETWORK"))).toBe("SERVICE_OFFLINE");
    expect(errorScenarioFor(err("BAD_RESPONSE"))).toBe("SERVICE_OFFLINE");
    expect(errorScenarioFor(new Error("fetch failed"))).toBe("SERVICE_OFFLINE");
  });

  it("treats listing conflicts and validation as the listing being unavailable", () => {
    expect(errorScenarioFor(err("CONFLICT"))).toBe("LISTING_UNAVAILABLE");
    expect(errorScenarioFor(err("NOT_FOUND"))).toBe("LISTING_UNAVAILABLE");
    expect(errorScenarioFor(err("VALIDATION_ERROR"))).toBe("LISTING_UNAVAILABLE");
  });

  it("keeps rail, liquidity, expiry and payment states distinct", () => {
    expect(errorScenarioFor(err("FIBER_UNAVAILABLE"))).toBe("RAIL_OFFLINE");
    expect(errorScenarioFor(err("FIBER_RPC_ERROR"))).toBe("RAIL_OFFLINE");
    expect(errorScenarioFor(err("INSUFFICIENT_LIQUIDITY"))).toBe("INSUFFICIENT_LIQUIDITY");
    expect(errorScenarioFor(err("INVOICE_EXPIRED"))).toBe("EXPIRED_WHILE_POLLING");
    // A failed payment is not an expired hold: the invoice window may still be open.
    expect(errorScenarioFor(err("PAYMENT_FAILED"))).toBe("PAYMENT_FAILED");
  });

  it("passes the server message through so the UI can quote it", () => {
    const conflict = err("CONFLICT", "This listing is for rent only");
    expect(designErrorMessage(conflict)).toBe("This listing is for rent only");
    expect(designErrorMessage("nope")).toBeUndefined();
  });
});
