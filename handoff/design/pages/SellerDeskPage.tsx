import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  CheckCircle2,
  ExternalLink,
  MapPin,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  HandoffItem,
  calculateFeeBreakdown,
  formatMeetupWindow,
  listingMode,
  validateHandoffDraft,
} from '../domain/escrow';
import { useHandoffStore } from '../state/HandoffStore';
import { uploadListingPhotos } from '../state/api';
import { CopyableField } from '../components/CopyableField';
import { HandoffCard } from '../components/HandoffCard';
import { EmptyReceiptIllustration } from '../components/SealMark';

interface SellerDeskPageProps {
  onNavigate: (path: string) => void;
}

function defaultStartLocal(): string {
  const d = new Date(Date.now() + 2 * 60 * 60 * 1000);
  d.setMinutes(0, 0, 0);
  return d.toISOString().slice(0, 16);
}

function defaultEndLocal(): string {
  const d = new Date(Date.now() + 4 * 60 * 60 * 1000);
  d.setMinutes(0, 0, 0);
  return d.toISOString().slice(0, 16);
}

const PRICE_PRESETS = ['5', '100', '500', '1250'];
const RENT_PRESETS = ['0.1', '0.5', '1', '2.5'];
const MODE_OPTIONS: Array<{ value: 'SALE' | 'RENT' | 'BOTH'; label: string; hint: string }> = [
  { value: 'SALE', label: 'Sell only', hint: 'Escrow link' },
  { value: 'RENT', label: 'Rent only', hint: 'Meter link' },
  { value: 'BOTH', label: 'Sell or rent', hint: 'Both flows' },
];
const MIN_PHOTOS = 2;
const MAX_PHOTOS = 6;
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const ACCEPTED_PHOTOS = ['image/jpeg', 'image/png', 'image/webp'];

type PhotoDraft = { file: File; url: string };

export function SellerDeskPage({ onNavigate }: SellerDeskPageProps) {
  const { handoffs, createHandoff, assetLabel, feeBps } = useHandoffStore();

  const [title, setTitle] = useState('');
  const [mode, setMode] = useState<'SALE' | 'RENT' | 'BOTH'>('BOTH');
  const [priceRusd, setPriceRusd] = useState('');
  const [rentPriceRusd, setRentPriceRusd] = useState('');
  const [meetupPlace, setMeetupPlace] = useState('');
  const [meetupStartsAt, setMeetupStartsAt] = useState(defaultStartLocal);
  const [meetupEndsAt, setMeetupEndsAt] = useState(defaultEndLocal);
  const [description, setDescription] = useState('');
  const [photos, setPhotos] = useState<PhotoDraft[]>([]);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const [submittedAttempt, setSubmittedAttempt] = useState(false);
  const [createdItem, setCreatedItem] = useState<HandoffItem | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const validation = useMemo(
    () =>
      validateHandoffDraft({
        title,
        mode,
        priceRusd,
        rentPriceRusd,
        meetupPlace,
        meetupStartsAt,
        meetupEndsAt,
        description,
      }),
    [title, mode, priceRusd, rentPriceRusd, meetupPlace, meetupStartsAt, meetupEndsAt, description]
  );

  const sells = mode === 'SALE' || mode === 'BOTH';
  const rents = mode === 'RENT' || mode === 'BOTH';
  const breakdown = useMemo(() => calculateFeeBreakdown(priceRusd), [priceRusd]);
  const rentBreakdown = useMemo(() => calculateFeeBreakdown(rentPriceRusd), [rentPriceRusd]);

  // Release object URLs when the selection changes or the page unmounts.
  useEffect(() => {
    return () => {
      photos.forEach((photo) => URL.revokeObjectURL(photo.url));
    };
  }, [photos]);

  const addPhotos = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const errors: string[] = [];
    const accepted: PhotoDraft[] = [];

    for (const file of Array.from(files)) {
      if (!ACCEPTED_PHOTOS.includes(file.type)) {
        errors.push(`${file.name}: use JPEG, PNG or WebP.`);
        continue;
      }
      if (file.size > MAX_PHOTO_BYTES) {
        errors.push(`${file.name}: larger than 5 MB.`);
        continue;
      }
      accepted.push({ file, url: URL.createObjectURL(file) });
    }

    const room = Math.max(0, MAX_PHOTOS - photos.length);
    if (accepted.length > room) {
      errors.push(`You can add up to ${MAX_PHOTOS} photos.`);
    }
    const next = accepted.slice(0, room);
    if (next.length > 0) setPhotos((prev) => [...prev, ...next]);
    setPhotoError(errors.length > 0 ? (errors[0] ?? null) : null);
    if (photoInputRef.current) photoInputRef.current.value = '';
  };

  const removePhoto = (url: string) => {
    setPhotos((prev) => {
      const target = prev.find((photo) => photo.url === url);
      if (target) URL.revokeObjectURL(target.url);
      return prev.filter((photo) => photo.url !== url);
    });
    setPhotoError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittedAttempt(true);
    if (!validation.valid || submitting) {
      return;
    }
    if (photos.length < MIN_PHOTOS) {
      setPhotoError(`Add at least ${MIN_PHOTOS} photos of the item.`);
      return;
    }
    setSubmitting(true);
    setSubmitError(null);
    setPhotoError(null);
    try {
      const images = await uploadListingPhotos(photos.map((photo) => photo.file));
      const created = await createHandoff({
        title,
        description,
        mode,
        priceRusd,
        ...(rents ? { rentPriceRusd } : {}),
        meetupPlace,
        meetupStartsAt,
        meetupEndsAt,
        images,
      });
      photos.forEach((photo) => URL.revokeObjectURL(photo.url));
      setPhotos([]);
      setCreatedItem(created);
      setTitle('');
      setPriceRusd('');
      setRentPriceRusd('');
      setMeetupPlace('');
      setDescription('');
      setSubmittedAttempt(false);
    } catch (error) {
      setSubmitError(
        error instanceof Error && error.message
          ? error.message
          : 'Could not create the handoff.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const shareUrl = createdItem
    ? `${typeof window !== 'undefined' ? window.location.origin : 'https://handoff.demo'}/h/${createdItem.id}`
    : '';
  const createdMode = createdItem ? listingMode(createdItem) : 'BOTH';

  const previewWindow =
    meetupStartsAt && meetupEndsAt && !validation.errors.meetupEndsAt
      ? formatMeetupWindow(
          new Date(meetupStartsAt).toISOString(),
          new Date(meetupEndsAt).toISOString()
        )
      : 'Choose meetup window';

  return (
    <div className="mx-auto max-w-[1360px] px-4 sm:px-8 pt-8 pb-10 space-y-8">
      <div className="space-y-1.5 max-w-2xl">
        <div className="font-condensed text-xs font-extrabold uppercase tracking-wider text-[#9E3300]">
          Seller desk Ãƒâ€šÃ‚Â· Testnet demo
        </div>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#181818]">
          Create a handoff link
        </h1>
        <p className="text-sm sm:text-base text-[#383838]">
          Choose whether this link sells, rents, or does both. Set the prices and public meetup details, then share the waybill so the other side commits before you leave home.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Form or Share Receipt */}
        <div className="lg:col-span-6 space-y-6">
          {createdItem ? (
            <section
              aria-label="Handoff link created"
              className="rounded-[20px] bg-white shadow-[0_8px_24px_rgba(0,0,0,0.08)] overflow-hidden"
            >
              <div className="bg-[#E6F8EE] border-b border-[#B7E7CC] p-5 flex items-start gap-3">
                <CheckCircle2
                  className="w-5 h-5 text-[#0B6E3D] shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div className="space-y-1">
                  <h2 className="font-display text-lg font-bold text-[#181818]">
                    Handoff link ready
                  </h2>
                  <p className="text-sm text-[#181818]">
                    {createdMode === 'RENT'
                      ? `Send this link to your renter. They authorise units and each unit pays ${createdItem.rentPriceRusd ?? createdItem.priceRusd} ${assetLabel} straight to you.`
                      : createdMode === 'SALE'
                        ? `Send this link to your buyer. You will see "Funds secured, not captured" once they lock ${createdItem.priceRusd} ${assetLabel}.`
                        : `One link, two flows: buyers can lock ${createdItem.priceRusd} ${assetLabel} in escrow, and renters can meter it at ${createdItem.rentPriceRusd ?? createdItem.priceRusd} ${assetLabel} per unit.`}
                  </p>
                </div>
              </div>

              <div className="p-6 space-y-5">
                <div className="rounded-[14px] bg-[#F4F4F4] p-4 space-y-1">
                  <div className="font-display text-base font-bold text-[#181818]">
                    {createdItem.title}
                  </div>
                  <div className="font-mono text-xs text-[#525252] tabular-nums">
                    {createdMode === 'RENT'
                      ? `${createdItem.rentPriceRusd ?? createdItem.priceRusd} ${assetLabel} /unit`
                      : createdMode === 'BOTH'
                        ? `${createdItem.priceRusd} ${assetLabel} sale · ${createdItem.rentPriceRusd ?? createdItem.priceRusd} ${assetLabel}/unit`
                        : `${createdItem.priceRusd} ${assetLabel}`}{' '}
                    · {createdItem.meetupPlace}
                  </div>
                </div>

                <CopyableField
                  label="Shareable buyer link"
                  value={shareUrl}
                  accessibleName="Copy handoff link"
                  truncate={false}
                />

                <div className="flex flex-col sm:flex-row gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => onNavigate(`/h/${createdItem.id}`)}
                    className="min-h-[44px] flex-1 inline-flex items-center justify-center gap-2 rounded-[12px] bg-[#B23C00] px-4 py-2.5 text-sm font-bold text-white sticker-cutout-sm hover:bg-[#9A3300] transition-all"
                  >
                    <span>Preview as buyer</span>
                    <ExternalLink className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setCreatedItem(null)}
                    className="min-h-[44px] px-4 py-2.5 rounded-[12px] border border-[#CCCCCC] bg-white text-sm font-semibold text-[#181818] hover:bg-[#F3F3F3] transition-colors"
                  >
                    Create another
                  </button>
                </div>
              </div>
            </section>
          ) : (
            <form
              onSubmit={handleSubmit}
              noValidate
              className="rounded-[20px] bg-white p-5 sm:p-6 space-y-5 shadow-[0_8px_24px_rgba(0,0,0,0.08)]"
            >
              <div className="space-y-1.5">
                <label
                  htmlFor="sell-item"
                  className="block text-sm font-bold text-[#181818]"
                >
                  Item name
                </label>
                <input
                  id="sell-item"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. NVIDIA RTX 4090 Founders Edition"
                  maxLength={125}
                  aria-invalid={Boolean(submittedAttempt && validation.errors.title)}
                  className="w-full min-h-[44px] rounded-[12px] border border-[#CCCCCC] bg-white px-3.5 py-2.5 text-sm text-[#181818] placeholder:text-[#737373] focus:border-[#E04E00] focus-visible:outline-2 focus-visible:outline-[#9E3300]"
                />
                {submittedAttempt && validation.errors.title && (
                  <p className="text-xs font-semibold text-[#B91C1C]" role="alert">
                    {validation.errors.title}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <span className="block text-sm font-bold text-[#181818]">What is this link for?</span>
                <div
                  role="radiogroup"
                  aria-label="Listing mode"
                  className="grid grid-cols-1 sm:grid-cols-3 gap-2"
                >
                  {MODE_OPTIONS.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      role="radio"
                      aria-checked={mode === option.value}
                      onClick={() => setMode(option.value)}
                      className={`min-h-[44px] rounded-[12px] border px-3 py-2 text-left transition-colors ${
                        mode === option.value
                          ? 'border-[#181818] bg-[#181818] text-white'
                          : 'border-[#CCCCCC] bg-white text-[#181818] hover:bg-[#F5F5F5]'
                      }`}
                    >
                      <span className="block font-condensed text-xs font-extrabold uppercase tracking-wider">
                        {option.label}
                      </span>
                      <span
                        className={`block text-[11px] ${
                          mode === option.value ? 'text-[#DDDDDD]' : 'text-[#525252]'
                        }`}
                      >
                        {option.hint}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {sells && (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="sell-price"
                    className="block text-sm font-bold text-[#181818]"
                  >
                    Price ({assetLabel})
                  </label>
                  <div className="flex items-center gap-1">
                    {PRICE_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setPriceRusd(preset)}
                        className={`px-2.5 py-1 rounded-[8px] text-xs font-mono font-semibold transition-colors ${
                          priceRusd === preset
                            ? 'bg-[#181818] text-white'
                            : 'bg-[#EFEFEF] text-[#383838] hover:bg-[#E2E2E2]'
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="relative">
                  <input
                    id="sell-price"
                    type="text"
                    inputMode="decimal"
                    value={priceRusd}
                    onChange={(e) => setPriceRusd(e.target.value)}
                    placeholder="5.00"
                    aria-invalid={Boolean(submittedAttempt && validation.errors.priceRusd)}
                    className="w-full min-h-[44px] rounded-[12px] border border-[#CCCCCC] bg-white pl-3.5 pr-16 py-2.5 font-mono text-sm text-[#181818] placeholder:text-[#737373] tabular-nums focus:border-[#E04E00] focus-visible:outline-2 focus-visible:outline-[#9E3300]"
                  />
                  <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 font-mono text-xs font-bold text-[#525252]">
                    {assetLabel}
                  </span>
                </div>
                {submittedAttempt && validation.errors.priceRusd && (
                  <p className="text-xs font-semibold text-[#B91C1C]" role="alert">
                    {validation.errors.priceRusd}
                  </p>
                )}

                <div className="rounded-[14px] bg-[#F5F5F5] px-4 py-3 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between text-[#525252]">
                    <span>Buyer locks</span>
                    <span className="font-mono tabular-nums text-[#181818]">
                      {breakdown.valid ? `${breakdown.amountFormatted} ${assetLabel}` : 'ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[#525252]">
                    <span>{feeBps / 100}% seller fee (only on release)</span>
                    <span className="font-mono tabular-nums">
                      {breakdown.valid ? `-${breakdown.feeFormatted} ${assetLabel}` : 'ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â'}
                    </span>
                  </div>
                  <div className="ledger-rule pt-1.5 flex items-center justify-between font-bold text-[#181818]">
                    <span>You receive on release</span>
                    <span className="font-mono tabular-nums text-[#0B6E3D]">
                      {breakdown.valid ? `${breakdown.netFormatted} ${assetLabel}` : 'ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â'}
                    </span>
                  </div>
                </div>
              </div>
              )}

              {rents && (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="sell-rent-price"
                    className="block text-sm font-bold text-[#181818]"
                  >
                    Rental price per unit ({assetLabel})
                  </label>
                  <div className="flex items-center gap-1">
                    {RENT_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setRentPriceRusd(preset)}
                        className={`px-2.5 py-1 rounded-[8px] text-xs font-mono font-semibold transition-colors ${
                          rentPriceRusd === preset
                            ? 'bg-[#181818] text-white'
                            : 'bg-[#EFEFEF] text-[#383838] hover:bg-[#E2E2E2]'
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="relative">
                  <input
                    id="sell-rent-price"
                    type="text"
                    inputMode="decimal"
                    value={rentPriceRusd}
                    onChange={(e) => setRentPriceRusd(e.target.value)}
                    placeholder="0.50"
                    aria-invalid={Boolean(submittedAttempt && validation.errors.rentPriceRusd)}
                    className="w-full min-h-[44px] rounded-[12px] border border-[#CCCCCC] bg-white pl-3.5 pr-20 py-2.5 font-mono text-sm text-[#181818] placeholder:text-[#737373] tabular-nums focus:border-[#1842B6] focus-visible:outline-2 focus-visible:outline-[#1842B6]"
                  />
                  <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 font-mono text-xs font-bold text-[#525252]">
                    per unit
                  </span>
                </div>
                {submittedAttempt && validation.errors.rentPriceRusd && (
                  <p className="text-xs font-semibold text-[#B91C1C]" role="alert">
                    {validation.errors.rentPriceRusd}
                  </p>
                )}

                <div className="rounded-[14px] bg-[#F5F5F5] px-4 py-3 text-xs leading-relaxed text-[#525252]">
                  Each metered unit pays{' '}
                  <strong className="text-[#181818]">
                    {rentBreakdown.valid
                      ? `${rentBreakdown.amountFormatted} ${assetLabel}`
                      : '\u2014'}
                  </strong>{' '}
                  straight to you, with no platform fee. A renter authorises the number of units
                  and the meter stops at that cap.
                </div>
              </div>
              )}

              <div className="space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="sell-starts"
                      className="block text-sm font-bold text-[#181818]"
                    >
                      Meetup starts (local time)
                    </label>
                    <input
                      id="sell-starts"
                      type="datetime-local"
                      value={meetupStartsAt}
                      onChange={(e) => setMeetupStartsAt(e.target.value)}
                      aria-invalid={Boolean(
                        submittedAttempt && validation.errors.meetupStartsAt
                      )}
                      className="w-full min-h-[44px] rounded-[12px] border border-[#CCCCCC] bg-white px-3 py-2 text-xs font-mono text-[#181818] focus:border-[#E04E00] focus-visible:outline-2 focus-visible:outline-[#9E3300]"
                    />
                    {submittedAttempt && validation.errors.meetupStartsAt && (
                      <p className="text-xs font-semibold text-[#B91C1C]" role="alert">
                        {validation.errors.meetupStartsAt}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="sell-ends"
                      className="block text-sm font-bold text-[#181818]"
                    >
                      Meetup ends (local time)
                    </label>
                    <input
                      id="sell-ends"
                      type="datetime-local"
                      value={meetupEndsAt}
                      onChange={(e) => setMeetupEndsAt(e.target.value)}
                      aria-invalid={Boolean(
                        submittedAttempt && validation.errors.meetupEndsAt
                      )}
                      className="w-full min-h-[44px] rounded-[12px] border border-[#CCCCCC] bg-white px-3 py-2 text-xs font-mono text-[#181818] focus:border-[#E04E00] focus-visible:outline-2 focus-visible:outline-[#9E3300]"
                    />
                    {submittedAttempt && validation.errors.meetupEndsAt && (
                      <p className="text-xs font-semibold text-[#B91C1C]" role="alert">
                        {validation.errors.meetupEndsAt}
                      </p>
                    )}
                  </div>
                </div>
                <div className="text-xs text-[#525252] tabular-nums">
                  Buyers see:{' '}
                  <span className="font-mono font-semibold text-[#181818]">{previewWindow}</span>
                </div>
              </div>

              {validation.warnings.pastMeetup && (
                <div className="flex items-start gap-2 rounded-[12px] border border-[#E6B86A] bg-[#FFF5DF] px-3.5 py-2.5 text-xs text-[#8C4500]">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{validation.warnings.pastMeetup}</span>
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="sell-place"
                  className="block text-sm font-bold text-[#181818]"
                >
                  Public meetup place
                </label>
                <input
                  id="sell-place"
                  type="text"
                  value={meetupPlace}
                  onChange={(e) => setMeetupPlace(e.target.value)}
                  placeholder="e.g. Blue Bottle Coffee, Mint Plaza"
                  aria-invalid={Boolean(
                    submittedAttempt && validation.errors.meetupPlace
                  )}
                  className="w-full min-h-[44px] rounded-[12px] border border-[#CCCCCC] bg-white px-3.5 py-2.5 text-sm text-[#181818] placeholder:text-[#737373] focus:border-[#E04E00] focus-visible:outline-2 focus-visible:outline-[#9E3300]"
                />
                {submittedAttempt && validation.errors.meetupPlace && (
                  <p className="text-xs font-semibold text-[#B91C1C]" role="alert">
                    {validation.errors.meetupPlace}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="sell-description"
                    className="block text-sm font-bold text-[#181818]"
                  >
                    Inspection notes (optional)
                  </label>
                  <span
                    className={`font-mono text-xs tabular-nums ${
                      description.length > 600 ? 'text-[#B91C1C]' : 'text-[#525252]'
                    }`}
                  >
                    {description.length}/600
                  </span>
                </div>
                <textarea
                  id="sell-description"
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Condition, serial check, accessories included..."
                  className="w-full rounded-[12px] border border-[#CCCCCC] bg-white px-3.5 py-2.5 text-sm text-[#181818] placeholder:text-[#737373] focus:border-[#E04E00] focus-visible:outline-2 focus-visible:outline-[#9E3300]"
                />
                {submittedAttempt && validation.errors.description && (
                  <p className="text-xs font-semibold text-[#B91C1C]" role="alert">
                    {validation.errors.description}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="sell-photos"
                    className="block text-sm font-bold text-[#181818]"
                  >
                    Item photos
                  </label>
                  <span
                    className={`font-mono text-xs tabular-nums ${
                      photos.length < MIN_PHOTOS ? 'text-[#B91C1C]' : 'text-[#525252]'
                    }`}
                  >
                    {photos.length}/{MAX_PHOTOS} Ãƒâ€šÃ‚Â· min {MIN_PHOTOS}
                  </span>
                </div>

                <div className="rounded-[12px] border border-dashed border-[#CCCCCC] bg-[#FAFAFA] p-3.5 space-y-3">
                  {photos.length > 0 && (
                    <ul className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                      {photos.map((photo) => (
                        <li key={photo.url} className="relative">
                          <img
                            src={photo.url}
                            alt="Selected item photo"
                            className="h-20 w-full rounded-[8px] border border-[#E2E2E2] object-cover"
                          />
                          <button
                            type="button"
                            onClick={() => removePhoto(photo.url)}
                            aria-label="Remove photo"
                            className="absolute -right-1.5 -top-1.5 inline-flex h-6 w-6 items-center justify-center rounded-full border border-[#181818] bg-white text-[#181818] hover:bg-[#F0F0F0] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#9E3300]"
                          >
                            <X className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => photoInputRef.current?.click()}
                      className="inline-flex min-h-[40px] items-center gap-2 rounded-[10px] border border-[#181818] bg-white px-3.5 py-2 text-xs font-bold text-[#181818] hover:bg-[#F0F0F0] transition-colors focus-visible:outline-2 focus-visible:outline-[#9E3300]"
                    >
                      <Camera className="h-4 w-4" aria-hidden="true" />
                      {photos.length > 0 ? 'Add more photos' : 'Choose photos'}
                    </button>
                    <span className="text-xs text-[#525252]">
                      At least {MIN_PHOTOS} photos Ãƒâ€šÃ‚Â· JPEG, PNG or WebP Ãƒâ€šÃ‚Â· up to 5 MB each
                    </span>
                  </div>

                  <input
                    ref={photoInputRef}
                    id="sell-photos"
                    type="file"
                    multiple
                    tabIndex={-1}
                    accept={ACCEPTED_PHOTOS.join(',')}
                    onChange={(e) => addPhotos(e.target.files)}
                    className="sr-only"
                  />
                </div>

                {(photoError || (submittedAttempt && photos.length < MIN_PHOTOS)) && (
                  <p className="text-xs font-semibold text-[#B91C1C]" role="alert">
                    {photoError ?? `Add at least ${MIN_PHOTOS} photos of the item.`}
                  </p>
                )}
              </div>

              <div className="rounded-[12px] bg-[#F5F5F5] px-3.5 py-3 flex items-start gap-2.5 text-xs text-[#525252]">
                <ShieldCheck className="w-4 h-4 text-[#0B6E3D] shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  Testnet demo. The escrow service holds the funds until the buyer releases them after inspection.
                </span>
              </div>

              {submitError && (
                <p
                  className="rounded-[12px] bg-[#FEE2E2] px-3.5 py-3 text-xs font-semibold text-[#B91C1C]"
                  role="alert"
                >
                  {submitError}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="min-h-[48px] w-full inline-flex items-center justify-center gap-2 rounded-[14px] bg-[#B23C00] px-5 py-3 font-condensed text-base font-extrabold uppercase tracking-wider text-white sticker-cutout-sm hover:bg-[#9A3300] active:scale-[0.98] transition-all focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#181818] disabled:cursor-not-allowed disabled:opacity-60"
              >
                <span>{submitting ? 'Creating handoffÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¦' : 'Create handoff link'}</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </form>
          )}
        </div>

        {/* Right: Live Buyer Preview + Existing Handoffs */}
        <div className="lg:col-span-6 space-y-6">
          {/* Live Buyer Ticket Preview */}
          {!createdItem && (
            <div className="rounded-[20px] bg-white shadow-[0_6px_18px_rgba(0,0,0,0.06)] overflow-visible">
              <div className="px-5 py-3.5 border-b border-[#EAEAEA] bg-[#F8F8F8] rounded-t-[20px] flex items-center justify-between">
                <span className="font-condensed text-xs font-extrabold uppercase tracking-wider text-[#525252]">
                  Live buyer waybill preview
                </span>
                <span className="rounded-[8px] bg-[#FFD60A] px-2 py-0.5 font-condensed text-xs font-extrabold uppercase tracking-wider text-[#141414]">
                  Open
                </span>
              </div>
              <div className="p-5 space-y-3">
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-1 min-w-0">
                    <div className="font-display text-base font-bold text-[#181818] truncate">
                      {title.trim() || 'Your item name appears here'}
                    </div>
                    <div className="flex items-center gap-1.5 text-xs text-[#525252] truncate">
                      <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">
                        {meetupPlace.trim() || 'Public meetup place'}
                      </span>
                    </div>
                    <div className="font-mono text-xs text-[#525252] tabular-nums">
                      {previewWindow}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-display text-2xl font-extrabold text-[#181818] tabular-nums">
                      {breakdown.valid ? breakdown.amountFormatted : '0'}
                    </div>
                    <div className="font-mono text-xs font-bold text-[#525252]">{assetLabel}</div>
                  </div>
                </div>
              </div>
              <div className="waybill-perforation px-5 py-3.5 bg-[#F4F4F4] rounded-b-[20px] flex items-center justify-between text-xs text-[#525252]">
                <span>Buyer locks first Ãƒâ€šÃ‚Â· Inspects at meetup</span>
                <span className="font-mono font-bold text-[#0B6E3D] tabular-nums">
                  {breakdown.valid ? `Net ${breakdown.netFormatted} ${assetLabel}` : `${feeBps / 100}% seller fee`}
                </span>
              </div>
            </div>
          )}

          {/* Existing Handoffs */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#181818]">
                Existing handoffs
              </h2>
              <span className="font-mono text-xs text-[#454545] tabular-nums">
                {handoffs.length} listings
              </span>
            </div>

            {handoffs.length === 0 ? (
              <div className="rounded-[20px] bg-white p-8 flex flex-col items-center text-center gap-3 shadow-xs">
                <EmptyReceiptIllustration className="w-12 h-12 text-[#525252]" />
                <div className="font-display text-base font-bold text-[#181818]">
                  No handoffs yet
                </div>
                <p className="text-sm text-[#525252]">
                  Create your first handoff link on the left to test the escrow flow.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {handoffs.map((item) => (
                  <HandoffCard
                    key={item.id}
                    handoff={item}
                    variant="list"
                    onOpen={(id) => onNavigate(`/h/${id}`)}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
