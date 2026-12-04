import { NextResponse } from "next/server";
import { toAppError } from "./errors";

export async function jsonHandler<T>(fn: () => Promise<T>): Promise<NextResponse> {
  try {
    return NextResponse.json({ ok: true, data: await fn() });
  } catch (error) {
    const appError = toAppError(error);
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: appError.code,
          message: appError.message,
          ...(appError.details !== undefined ? { details: appError.details } : {}),
        },
      },
      { status: appError.httpStatus },
    );
  }
}
