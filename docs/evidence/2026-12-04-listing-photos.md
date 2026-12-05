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

## Real testnet verification (photos plus Fiber)

`npm run e2e:real` and `npm run e2e:real:cancel` were updated to upload two photos before creating
the listing, then ran against the live FNN v0.10.1 testnet nodes.

| Flow | Listing | Payment hash | Result |
|---|---|---|---|
| Release | `ho_a0c906a46fc045b1ad94effd` | `0x767a4404d5c22efe9b7a2c9015f6620c24fe2008e967fa0d33f831585f185819` | `RELEASED`, invoice `Paid`, payment `Success` |
| Refund | `ho_2b03d8f768e54b9dbfae8daa` | `0xfd44f4fb51577be6674837718df65fd1a68d6b5b3710f45d1aeb882efef45070` | `CANCELLED`, invoice `Cancelled`, payment `Failed`, listing re-opened |

Both listings expose exactly two images and both images are served:

```
ho_a0c906a46fc045b1ad94effd status=SOLD images=2
  200 image/png /api/uploads/3c5d24fb-adc3-4ffc-a954-f0748f1dbbb6.png
  200 image/png /api/uploads/f6f9fa57-cf0a-40a0-acb2-8dc5f8a5021d.png
ho_2b03d8f768e54b9dbfae8daa status=OPEN images=2
  200 image/png /api/uploads/0eac63eb-ae21-40fd-a621-27bc5f3b6cff.png
  200 image/png /api/uploads/3ffa9a7b-5325-4df8-806a-22f0dc1a521f.png
files on disk: 4
```

This closes the loop: the two-photo rule, local storage and serving work in the same run that
settles and refunds a real Fiber hold invoice.

## Photo UI audit — 8 widths

The new controls were audited separately from the rest of the page: font contrast is measured
against the effective background, and the page is checked for horizontal overflow at each width.

Widths: 320, 360, 390, 414, 430, 768, 1024, 1440.

```
label "Item photos"       17.76 : 1
photo counter              7.81 : 1
format hint                7.49 : 1
"Choose photos" button    17.76 : 1
inline error               6.47 : 1
remove-photo icon         17.76 : 1
page overflow              0 at every width
console errors             0 at every width
```

All measured text is above the 4.5:1 AA threshold; the smallest value is the error message at
6.47:1. No control drops below the 24×24 px target (the remove button measures exactly 24×24).

## Known limits

- Photos are files on the local disk, not object storage; a multi-instance deployment needs shared
  storage. See [../deployment.md](../deployment.md).
- There is no image resizing; a 5 MB upload is served as-is.
- Deleting a listing does not delete its files (there is no delete flow yet).
