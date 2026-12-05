import { describe, expect, it } from "vitest";
import { FiberRpcError } from "@/lib/fiber/rpc";
import {
  isInvoiceMissing,
  isPaymentSessionMissing,
  toAppError,
} from "@/lib/http/errors";

function rpcError(message: string): FiberRpcError {
  return new FiberRpcError("test", -32000, message);
}

describe("toAppError — Fiber RPC mapping", () => {
  it("maps the real outbound-liquidity error", () => {
    const error = toAppError(
      rpcError(
        "Send payment error: Failed to build route, Insufficient balance: max outbound liquidity 0 is insufficient, required amount: 50000000",
      ),
    );
    expect(error.code).toBe("INSUFFICIENT_LIQUIDITY");
    expect(error.httpStatus).toBe(409);
  });

  it("maps a missing receiver payment session to NOT_FOUND", () => {
    const error = toAppError(
      rpcError(`Payment session not found: Hash256(0x${"1".repeat(64)})`),
    );
    expect(error.code).toBe("NOT_FOUND");
    expect(error.httpStatus).toBe(404);
  });

  it("maps a missing invoice to NOT_FOUND", () => {
    expect(toAppError(rpcError("InvalidParameter: Invoice not found")).code).toBe("NOT_FOUND");
  });

  it("maps a stale peer connection to FIBER_UNAVAILABLE", () => {
    const error = toAppError(
      rpcError("Peer Pubkey(02aa)'s feature not found, waiting for peer to send Init message"),
    );
    expect(error.code).toBe("FIBER_UNAVAILABLE");
    expect(error.httpStatus).toBe(503);
  });

  it("does not treat TransactionFailedToVerify as PAYMENT_FAILED", () => {
    const error = toAppError(rpcError("TransactionFailedToVerify: Verification failed"));
    expect(error.code).toBe("FIBER_RPC_ERROR");
    expect(error.httpStatus).toBe(502);
  });

  it("maps invoice state conflicts", () => {
    expect(toAppError(rpcError("invoice is not open (status Received)")).code).toBe("CONFLICT");
    expect(toAppError(rpcError("invoice is already paid")).code).toBe("CONFLICT");
  });

  it("maps send payment failures", () => {
    expect(toAppError(rpcError("Send payment error: InvoiceCancelled")).code).toBe(
      "PAYMENT_FAILED",
    );
  });

  it("maps expiry", () => {
    expect(toAppError(rpcError("invoice expired")).code).toBe("INVOICE_EXPIRED");
  });

  it("does not report an internal SyntaxError as bad client input", () => {
    // A corrupt JSON data file raises SyntaxError, which used to surface as
    // "Request body must be valid JSON" and hid the real fault.
    const error = new SyntaxError("Unexpected token \uFEFF in JSON at position 0");
    const mapped = toAppError(error);
    expect(mapped.code).toBe("INTERNAL_ERROR");
    expect(mapped.httpStatus).toBe(500);
    expect(mapped.message).not.toMatch(/request body/i);
  });
});

describe("Fiber error predicates", () => {
  it("detects a missing payment session", () => {
    expect(isPaymentSessionMissing(rpcError("Payment session not found: Hash256(0x01)"))).toBe(
      true,
    );
    expect(isPaymentSessionMissing(rpcError("invoice not found"))).toBe(false);
    expect(isPaymentSessionMissing(new Error("Payment session not found"))).toBe(false);
  });

  it("detects a missing invoice", () => {
    expect(isInvoiceMissing(rpcError("Invoice not found: Hash256(0x01)"))).toBe(true);
    expect(isInvoiceMissing(rpcError("payment session not found"))).toBe(false);
  });
});
