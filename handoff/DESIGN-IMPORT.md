# Design import — source and integration notes

The UI in `design/` is an imported design, rendered by Next.js App Router pages. The current
visual system is the **"Tactile Die-Cut Studio Grey"** redesign; the full import record is in
[`../docs/evidence/2026-12-04-studio-redesign.md`](../docs/evidence/2026-12-04-studio-redesign.md).

## Current source (Studio Grey)

- Delivered as a Vite/React zip, imported **as-is**: pages, components, domain logic, seed data,
  CSS tokens, fonts and the `StickerArt` wordmark/sticker component.
- **Products, images and wording were preserved from the previous design** (the four listings and
  their JPGs, plus copy such as "Buyer copy / Seller copy", "Table pass", "Escrow sum",
  "Carbon-copy proof receipt"). Where the redesign renamed those labels, the original wording was
  restored.
- The design's hash router (`#/sell`, `#/h/:id`) was replaced by real Next.js routes; the seller
  form now awaits the API-backed `createHandoff`.
- Header section links (`How it works`, `Why Fiber`) scroll correctly, including from other pages
  and from the mobile menu.
- Colours were tuned one step darker to clear WCAG AA (measured; see the evidence document).

## Historical note (first import, 2026-12-03)

The first design zip was corrupted by UTF-8 byte replacement, so its text entries were recovered by
carving local-file payloads and the four image files were unrecoverable. Those four images were
replaced with clean Wikimedia Commons equivalents and composed to 1600×1200 at the same filenames;
they are still used today and are demo approximations, not the original photos. Credits and
licences: [`public/src/assets/images/ATTRIBUTION.md`](public/src/assets/images/ATTRIBUTION.md).

## Integration boundary

`design/` renders UI and keeps local presentation state only. Every money action goes through the
Next.js API (`design/state/api.ts` → `app/api/*` → `lib/domain` → `lib/fiber`), and the API-backed
store in `design/state/HandoffStore.tsx` is the single adapter between the two.

The design's own `App.tsx` and `main.tsx` are not used; `app/page.tsx`, `app/sell/page.tsx`,
`app/h/[id]/page.tsx`, `app/matrix/page.tsx` and `components/design-shell.tsx` provide the shell,
navigation and provider.
