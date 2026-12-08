# Documentation

Start with the [README](../README.md). This folder holds the reference material behind it:
how the HTTP API behaves, how the system is built, how to run and deploy it, the verified
Fiber protocol facts, and the evidence for every technical claim.

| If you want to… | Read |
|---|---|
| Watch the demo | [3-minute walkthrough](https://drive.google.com/file/d/1B7UVmxnYJnpzMRc9l0bV6gDgKVqWfvh1/view?usp=sharing) · [what it shows](demo/README.md) |
| See the UI without running it | [screenshot gallery](screenshots/README.md) |
| Call the HTTP API or check a route contract | [api.md](api.md) |
| See the system design and data flow | [architecture.md](architecture.md) |
| Run it locally, mock or testnet | [getting-started.md](getting-started.md) |
| Know what is, and is not, on-chain | [smart-contracts.md](smart-contracts.md) |
| Host it | [deployment.md](deployment.md) |
| Check a Fiber RPC detail we rely on | [fiber-reference.md](fiber-reference.md) |
| Understand a design decision | [decisions.md](decisions.md) |
| Reproduce the testnet nodes | [runbook.md](runbook.md) |
| See the verified proof | [evidence/](evidence/README.md) |

## Keeping this documentation true

Source code is the single source of truth. When you change anything, update docs in the same
change, in this order:

1. **Route or schema changed?** Update [`api.md`](api.md) and, if a screen changed, the
   screenshots in [`screenshots/`](screenshots).
2. **Protocol behaviour or a Fiber fact changed?** Update [`fiber-reference.md`](fiber-reference.md)
   and add an evidence file under [`evidence/`](evidence) with the command output you actually saw.
3. **A decision changed?** Append an ADR to [`decisions.md`](decisions.md); mark the old one
   superseded instead of deleting it.
4. Run `npm run check`, `npm run build`, `node tools/check-links.mjs` and
   `node tools/check-encoding.mjs` before committing. The encoding check exists because
   editing text on Windows can double-encode `—`, `·` and `…` into mojibake.

Evidence files are dated and are not rewritten: if a later change invalidates something in one,
add a "Superseded <date>" note that links to the newer evidence rather than editing history.

## Evidence

`evidence/` holds the proof for every technical claim: payment hashes, invoice and payment
transitions, channel state, the RUSD blocker, the protocol review and the deployment records.
[`evidence/README.md`](evidence/README.md) lists what each file proves.

## Housekeeping

- `node tools/check-links.mjs` — every relative link and image in the Markdown resolves.
- `node tools/check-encoding.mjs` — no double-encoded UTF-8 in source or docs.

