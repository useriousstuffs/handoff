# 2026-12-04 — Listing photos (2-6 per listing)

Listings now require photos: a seller uploads at least two images, the app stores them locally, and
the checkout shows a gallery.

## Rules enforced

| Rule | Where |
|---|---|
| 2 to 6 photos per listing | Zod schema in `lib/http/validation.ts` (the public creation path) |
| JPEG, PNG or WebP only | `lib/domain/uploads.ts` (declared type and magic-byte sniff) |
| 5 MB per file, 12 MB per upload request | `lib/domain/uploads.ts` and `app/api/uploads/route.ts` |
| Strict filenames, no traversal | `GET /api/uploads/<name>` only accepts `[a-z0-9-]+.(jpg|png|webp)` |
| Photos belong to a listing | References are stored on the handoff record as `images: string[]` |

Seed and internal test data may still create listings without photos; those render the procedural
placeholder. Only the API creation path enforces the two-photo minimum.

## Implementation

- `lib/domain/uploads.ts` — validation, magic-byte sniffing, storage under `DATA_DIR/uploads`, and
  a safe reader.
- `app/api/uploads/route.ts` — multipart upload, returns `/api/uploads/<uuid>.<ext>` references.
- `app/api/uploads/[name]/route.ts` — serves the bytes with `image/*` content type, immutable cache
  headers and `x-content-type-options: nosniff`.
- `design/state/api.ts` — `uploadListingPhotos()` and `images` on `createHandoffApi`.
- `design/pages/SellerDeskPage.tsx` — picker with previews, remove buttons, live counter, inline
  error and an upload-then-create submit.
- `design/pages/BuyerHandoffPage.tsx` — main image plus a thumbnail strip when there is more than
  one photo.

## Verification

Unit tests (`npm test`) — 51 tests total, 13 new:

```
tests/uploads.test.ts        8 tests  sniffing, storage, wrong bytes, empty, oversized, URL rules
tests/handoff-schema.test.ts 5 tests  0/1 photo rejected, 2-6 accepted, 7 rejected, bad refs
```

API smoke (`npm run smoke:photos`):

```
upload: 200  {"images":["/api/uploads/223d6631-….png","/api/uploads/b1b545ff-….png"]}
serve: 200 image/png bytes=70
traversal: 404
one photo: 400 Add at least 2 photos
create: 200 images: [ two references ]
view images: [ two references ]
PHOTO UPLOAD E2E PASSED
```

UI suite (`audit-flows.js`) — 58 steps, 0 failures, console clean at 1440/768/390. New steps:
`seller-photo-required` (submit without photos shows the inline error), `seller-create` (upload two
PNGs then create), `photos-on-checkout` (thumbnail strip present and switchable).

Layout probe at 320/390/768/1440:

```
form      page overflow 0, 2 thumbnails, remove button 24x24
checkout  page overflow 0, 2 gallery images, switching changes the main image
console   0 errors
```

Build: `next build` clean, including the Turbopack trace warning fix
(`turbopackIgnore` on the dynamic upload path).

## Known limits

- Photos are files on the local disk, not object storage; a multi-instance deployment needs shared
  storage. See [../deployment.md](../deployment.md).
- There is no image resizing; a 5 MB upload is served as-is.
- Deleting a listing does not delete its files (there is no delete flow yet).
