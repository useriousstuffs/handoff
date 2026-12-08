# Documentation

The documentation is split into two layers:

1. **Guides** — current documentation of the product, architecture, setup, chain integration and
   deployment. Start here.
2. **Project log** (`01`–`10`) — the working record kept for context: product thinking, decision
   log, runbook, demo walkthrough and validation plan. Some of it refers to earlier milestones and
   is deliberately preserved.

## Guides

| If you want to… | Read |
|---|---|
| Watch the demo | [3-minute walkthrough](https://drive.google.com/file/d/1B7UVmxnYJnpzMRc9l0bV6gDgKVqWfvh1/view?usp=sharing) · [scenes and recording notes](demo/README.md) |
| See the UI without running it | [screenshot gallery](screenshots/README.md) |
| Understand the plan that the code follows | [IMPLEMENTATION-PLAN.md](IMPLEMENTATION-PLAN.md) |
| Understand the project quickly | [../README.md](../README.md) |
| Call the HTTP API or check a route contract | [api.md](api.md) |
| See the system design and data flow | [architecture.md](architecture.md) |
| Run it locally, mock or testnet | [getting-started.md](getting-started.md) |
| Know what is, and is not, on-chain | [smart-contracts.md](smart-contracts.md) |
| Host it | [deployment.md](deployment.md) |
| See the verified proof | [evidence/2026-12-04-final-e2e.md](evidence/2026-12-04-final-e2e.md) |
| Check the Fiber API details we rely on | [04-FIBER.md](04-FIBER.md) |
| Understand a design decision | [06-DECISIONS.md](06-DECISIONS.md) |
| Reproduce the testnet nodes | [08-RUNBOOK.md](08-RUNBOOK.md) |
| Record or run the demo | [09-DEMO-WALKTHROUGH.md](09-DEMO-WALKTHROUGH.md) |

## Keeping this documentation true

Source code is the single source of truth. When you change anything, update docs in the same
change, in this order:

1. **Route or schema changed?** Update [`api.md`](api.md) and, if a screen changed, the
   screenshots in [`screenshots/`](screenshots).
2. **Protocol behaviour or a Fiber fact changed?** Update [`04-FIBER.md`](04-FIBER.md) and add an
   evidence file under [`evidence/`](evidence) with the command output you actually saw.
3. **A decision changed?** Append an ADR to [`06-DECISIONS.md`](06-DECISIONS.md); mark the old one
   superseded instead of deleting it.
4. **Status changed?** Update §5 of [`REFERENCE.md`](REFERENCE.md) — it is the one place that is
   meant to be edited for progress.
5. Run `npm run check`, `npm run build`, `node tools/check-links.mjs` and
   `node tools/check-encoding.mjs` before committing. The encoding check exists because
   editing text on Windows can double-encode `—`, `·` and `…` into mojibake.

Evidence files are dated and are not rewritten: if a later change invalidates something in one,
add a "Superseded <date>" note that links to the newer evidence rather than editing history.

## Project log

| Doc | Contents |
|---|---|
| [01-PRODUCT.md](01-PRODUCT.md) | Problem, audience, solution, business model |
| [02-PLAN.md](02-PLAN.md) | Architecture, phases, acceptance criteria, risks |
| [03-CODE-QUALITY.md](03-CODE-QUALITY.md) | TypeScript, structure, errors, security, testing rules |
| [04-FIBER.md](04-FIBER.md) | Verified v0.10.1 RPC schemas, units, hold-invoice lifecycle |
| [05-RESOURCES.md](05-RESOURCES.md) | Official docs, SDKs, faucets, prior art |
| [06-DECISIONS.md](06-DECISIONS.md) | Decision log |
| [07-OPEN-QUESTIONS.md](07-OPEN-QUESTIONS.md) | Unknowns and how they were resolved |
| [08-RUNBOOK.md](08-RUNBOOK.md) | Node setup, mock mode, troubleshooting |
| [09-DEMO-WALKTHROUGH.md](09-DEMO-WALKTHROUGH.md) | Demo walkthrough, disclosures, recording checklist |
| [10-VALIDATION.md](10-VALIDATION.md) | User-interview and validation plan |
| [REFERENCE.md](REFERENCE.md) | Engineering index and working rules |

## Evidence

`evidence/` holds the proof for every technical claim: payment hashes, invoice and payment
transitions, channel state, the RUSD blocker, the protocol review, UI audits and screenshots.

- [2026-12-04-final-e2e.md](evidence/2026-12-04-final-e2e.md) — final settle and refund on testnet
- [2026-12-04-real-app-e2e.md](evidence/2026-12-04-real-app-e2e.md) — product-level real payment
- [2026-12-04-real-testnet.md](evidence/2026-12-04-real-testnet.md) — first FNN hold, settle, cancel
- [2026-12-04-code-review.md](evidence/2026-12-04-code-review.md) — protocol assumptions vs v0.10.1 source
- [2026-12-04-responsive-audit.md](evidence/2026-12-04-responsive-audit.md) — layout, flows, accessibility
- [2026-12-04-studio-redesign.md](evidence/2026-12-04-studio-redesign.md) — design import and contrast pass
- [2026-12-04-factual-corrections.md](evidence/2026-12-04-factual-corrections.md) — settlement, decimals and fee claims checked against Fiber docs
- [2026-12-04-listing-photos.md](evidence/2026-12-04-listing-photos.md) — photo upload rules and verification
- [2026-12-04-rusd-blocked.md](evidence/2026-12-04-rusd-blocked.md) — why RUSD is deferred
- [2026-12-03-mock-e2e.md](evidence/2026-12-03-mock-e2e.md) — mock-loop verification
