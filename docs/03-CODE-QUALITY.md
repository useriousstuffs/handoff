# 03 — Code Quality Requirements

## Principles

- **Boring, typed, small, testable, secure.** Optimize for reviewability and demo reliability, not cleverness.
- Every file has one job. Every function has one reason to change.
- If it isn't tested, it isn't done.

---

## TypeScript

`tsconfig.json` must include:

```json
{
  "strict": true,
  "noUncheckedIndexedAccess": true,
  "exactOptionalPropertyTypes": true,
  "noImplicitOverride": true,
  "noFallthroughCasesInSwitch": true,
  "forceConsistentCasingInFileNames": true
}
```

- **No `any`.** Use `unknown` + zod at boundaries.
- No `as` casts on external data (RPC, JSON, env). Parse it.
- Use `as const` unions, not enums.
- Prefer `type` for data shapes and unions; use `interface` only for extension contracts.
- No floating-point money. Use `bigint` internally and decimal strings at rest.

---

## Naming and layout

- Files: `kebab-case.ts`. Components: `PascalCase.tsx`. Functions: `camelCase`.
- Constants: `UPPER_SNAKE_CASE`. Types: `PascalCase`. Booleans: `is/has/can/should`.
- TS/JSON API fields: `camelCase`. Fiber RPC fields: `snake_case` only inside `lib/fiber`.
- Boundaries:
  - `app/` — routing and UI only. No business logic.
  - `lib/domain/` — pure state machine and services. No Next.js imports.
  - `lib/fiber/` — RPC only. No DB.
  - `lib/db/` — persistence only. No RPC.
  - `components/` — presentational. Data via props.
- Mark server-only modules with `import "server-only"` (fiber, db, env).
- Never import a server module into a client component.

---

## Validation

- Every API body/query is parsed with a zod schema. No casting.
- Env is parsed at boot; fail fast with a readable error.
- RPC responses are parsed with lenient zod schemas (`.passthrough()` for unknown fields).
- Reject unknown fields in write endpoints (`.strict()`); cap string lengths; validate URLs/amounts/timestamps.

---

## Errors

- `AppError` with `code`, `httpStatus`, `message`, optional `details`.
- Codes: `VALIDATION_ERROR`, `NOT_FOUND`, `CONFLICT`, `FIBER_UNAVAILABLE`, `FIBER_RPC_ERROR`, `INSUFFICIENT_LIQUIDITY`, `INVOICE_EXPIRED`, `PAYMENT_FAILED`, `INTERNAL_ERROR`.
- API success: `{ "ok": true, "data": ... }`. Error: `{ "ok": false, "error": { "code", "message", "details?" } }`.
- Never leak raw RPC errors or stack traces to the client. Log context, map to a user message.
- Every invalid state transition is a `CONFLICT`, not a 500.

---

## Money and time

- Store base units as decimal strings (or `bigint`). `formatAmount(base, decimals)` only at the UI edge.
- RUSD: **8 decimals**. 1 RUSD = `100000000` base units. CKB: 8 decimals (shannons), but not interchangeable.
- Hex conversion happens only in `lib/fiber/amounts.ts`.
- Store timestamps as ISO-8601 UTC strings; compute with `Date.now()`; no local time.
- Tests: 0, 1, 0.00000001, large values, negative, non-numeric, overflow.

---

## State machine

- One transition function: `transition(order, action) -> Order`. Invalid transitions throw `AppError(CONFLICT)`.
- Table-driven tests for every valid and invalid transition.
- Persist state + event in one repository write.
- Release/cancel are idempotent: if already terminal, return the current state.
- Invariants are enforced in the domain, not the UI.

---

## Security

- **Preimage:** `crypto.randomBytes(32)`; stored in the order record; never logged, returned, or bundled client-side.
- `FIBER_RPC_TOKEN` and `PAYER_RPC_TOKEN` are server-only. No `NEXT_PUBLIC_` secrets.
- RPC binds to `127.0.0.1`; the app runs on the same host; firewall the rest.
- Basic in-memory rate limit on order creation (e.g., 10/min/IP) to prevent spam.
- MVP has **no auth**; the seller dashboard is a demo. Production: magic link or wallet signature. Document this.
- No cookies in MVP; same-origin JSON only.
- `.env` is gitignored; `.env.example` contains placeholders only.

## Logging

- Structured JSON: `{ level, event, orderId, handoffId, paymentHash, code, durationMs }`.
- Redact: preimage, tokens, full invoice payloads if they contain secrets.
- Log every state transition and RPC call (method, duration, error code), not full payloads.
- `/api/health` returns app status and node reachability; no secrets.

---

## Testing

- **Unit:** amounts, state machine, validation.
- **Integration:** RPC client against the mock server; repository against a temp data dir.
- **E2E:** `scripts/e2e.mjs` starts the mock, creates a handoff/order, pays, settles, asserts; `npm run verify`.
- Coverage target: `lib/domain` and `lib/fiber` ≥ 80% lines. Overall coverage is not a gate.
- Test names describe behavior: `it("moves AWAITING_PAYMENT to HELD only when payment is Success and invoice is Received")`.
- No network in unit tests.

---

## Tooling

The real `package.json` scripts (no formatter is configured; ESLint and Prettier are not
both used):

```json
{
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start",
    "lint": "eslint .",
    "typecheck": "tsc --noEmit",
    "test": "vitest run",
    "test:coverage": "vitest run --coverage",
    "check": "npm run typecheck && npm run lint && npm test",
    "mock:fiber": "tsx scripts/mock-fiber.ts",
    "seed": "tsx scripts/seed.ts",
    "verify": "tsx scripts/e2e.ts"
  }
}
```

- ESLint: `next/core-web-vitals` + `@typescript-eslint`; `no-explicit-any: error`; `no-console: warn`.
- Prettier: `printWidth: 100`, `singleQuote: true`, `trailingComma: "all"`, `semi: true`.

---

## Git

- Conventional commits: `feat:`, `fix:`, `docs:`, `test:`, `chore:`, `refactor:`.
- Small commits; one logical change each.
- Never commit `.env`, `data/`, `node_modules/`, `.next/`.
- `main` + feature branches; self-review the diff before merge.
- Commit body: what changed, why, how tested, risk.

---

## Definition of done (per feature)

- Acceptance criterion written.
- Types + zod schema.
- Error states handled.
- Tests added/updated.
- `npm run check` green.
- Docs updated if behavior/API changes: `docs/api.md` for any route change,
  `docs/REFERENCE.md` §5 status, and the relevant evidence file under `docs/evidence/`.
- Demo path verified manually.

---

## Anti-patterns

`any` · casting external data · floating money · business logic in components · direct `fetch` to the RPC · preimage in logs/API · exposing the RPC · `TODO` without an issue · giant files · hidden mocks.

