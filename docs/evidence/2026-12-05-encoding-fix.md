# Evidence — 2026-12-05 — Mojibake in the UI (fixed)

The seller desk and the listing-terms panel rendered garbled punctuation, including a run of
accents where an em dash belonged. Cause: earlier text edits on Windows re-encoded UTF-8
punctuation through cp1252, twice in some places.

## What was wrong

| Character | Encoding damage | Where |
|---|---|---|
| `—` | em dash, re-encoded twice (U+00C3 U+00A2 … U+20AC …) | seller desk ledger placeholders (3) |
| `·` | middle dot, re-encoded twice/three times | seller desk kicker, photo counter, photo hint, waybill footer (5) |
| `·` | middle dot, re-encoded once more in the new panel | listing-terms heading (3) |
| `…` | ellipsis, re-encoded | "Saving…", "Creating handoff…" |
| `—`, `·` | same damage in Markdown | `docs/06-DECISIONS.md` (38 lines) |

The exact byte runs are recorded in the commit message rather than repeated here, so this
file itself passes `tools/check-encoding.mjs`.

## Fix

A one-off repair decoded each run of cp1252 punctuation back through UTF-8 repeatedly until
it stopped changing, then wrote the files as UTF-8. 51 runs across 3 files:

```
design/components/EditListingPanel.tsx   4
design/pages/SellerDeskPage.tsx          9
docs/06-DECISIONS.md                    38
```

The diff contains only those punctuation characters — no other text moved.

## Guard against recurrence

`tools/check-encoding.mjs` scans `handoff/{design,app,components,lib,scripts}`, `docs/` and
the two READMEs for the `Â/Ã/â` + continuation pattern and exits non-zero on a hit:

```
scanned=121 mojibake_lines=0
```

It runs alongside `tools/check-links.mjs`, and `docs/README.md` lists both in the
documentation workflow.

## Render check (`ENCODING=PASS`)

```
{ "landingNoMojibake": true, "landingHasDash": true, "sellerNoMojibake": true,
  "sellerHasDot": true, "sellerPhotoHint": true, "sellerHasEmDash": true }
ENCODING=PASS
```

Asserted on the rendered DOM: `SELLER DESK · TESTNET DEMO`,
`At least 2 photos · JPEG, PNG or WebP · up to 5 MB each`, `Buyer locks first · Inspects at
meetup`, and the `—` ledger placeholders. Screenshot:
[`encoding-seller.png`](../screenshots/encoding-seller.png).
