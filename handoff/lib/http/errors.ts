import { ZodError } from "zod";
import { FiberRpcError } from "@/lib/fiber/rpc";
import { logger } from "@/lib/utils/logger";

export type ErrorCode =
  | "VALIDATION_ERROR"
  | "NOT_FOUND"
  | "CONFLICT"
  | "FIBER_UNAVAILABLE"
  | "FIBER_RPC_ERROR"
  | "INSUFFICIENT_LIQUIDITY"
  | "INVOICE_EXPIRED"
  | "PAYMENT_FAILED"
  | "INTERNAL_ERROR";

export class AppError extends Error {
  constructor(
    public readonly code: ErrorCode,
    message: string,
    public readonly httpStatus = 400,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "AppError";
  }
}

/** FNN reports a missing sender session for incoming payments on the receiver. */
export function isPaymentSessionMissing(error: unknown): boolean {
  return error instanceof FiberRpcError && /payment session not found/i.test(error.message);
}

export function isInvoiceMissing(error: unknown): boolean {
  return error instanceof FiberRpcError && /invoice not found/i.test(error.message);
}

export function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error;

  if (error instanceof ZodError) {
    return new AppError(
      "VALIDATION_ERROR",
      "Invalid request",
      400,
      error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
      })),
    );
  }

  if (error instanceof FiberRpcError) {
    const message = error.message.toLowerCase();

    // Order matters: check specific FNN messages before generic words. A blanket
    // `includes("failed")` used to swallow `TransactionFailedToVerify`.
    if (message.includes("unavailable")) {
      return new AppError("FIBER_UNAVAILABLE", "The payment rail is unavailable right now.", 503);
    }
    if (message.includes("feature not found")) {
      // "Peer Pubkey(..)'s feature not found, waiting for peer to send Init message"
      return new AppError(
        "FIBER_UNAVAILABLE",
        "The payment rail is not connected to that peer right now.",
        503,
      );
    }
    if (message.includes("payment session not found") || message.includes("invoice not found")) {
      return new AppError("NOT_FOUND", "Payment request not found.", 404);
    }
    if (message.includes("max outbound liquidity") || message.includes("insufficient balance")) {
      return new AppError(
        "INSUFFICIENT_LIQUIDITY",
        "Not enough liquidity to lock funds right now.",
        409,
      );
    }
    if (
      message.includes("invoice is not open") ||
      message.includes("invoice is not received") ||
      message.includes("already paid")
    ) {
      return new AppError(
        "CONFLICT",
        "This payment request already changed state. Refresh to see the latest status.",
        409,
      );
    }
    if (message.includes("expired")) {
      return new AppError("INVOICE_EXPIRED", "This payment request has expired.", 410);
    }
    if (message.includes("failed to build route") || message.includes("send payment error")) {
      return new AppError("PAYMENT_FAILED", "The payment failed. Nothing was captured.", 409);
    }
    return new AppError("FIBER_RPC_ERROR", "The payment rail rejected the request.", 502);
  }

  if (error instanceof Error && error.name === "SyntaxError") {
    // Deliberately not reported as "request body must be valid JSON": every route
    // parses bodies through `parseJsonBody`, which raises its own precise error.
    // A bare SyntaxError therefore comes from elsewhere (a corrupted JSON data file,
    // for example), and labelling it as bad client input hides real storage faults.
    logger.error("app.syntax_error", {
      message: error.message,
      stack: error.stack,
    });
    return new AppError("INTERNAL_ERROR", "Something went wrong.", 500);
  }

  logger.error("app.unhandled", {
    message: error instanceof Error ? error.message : String(error),
    stack: error instanceof Error ? error.stack : undefined,
  });
  return new AppError("INTERNAL_ERROR", "Something went wrong.", 500);
}
