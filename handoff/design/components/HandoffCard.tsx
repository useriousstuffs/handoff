import { useState } from 'react';
import { ArrowRight, MapPin, Package } from 'lucide-react';
import {
  HandoffItem,
  calculateFeeBreakdown,
  formatMeetupWindow,
  getShortVerificationCode,
  getStatePresentation,
  listingMode,
} from '../domain/escrow';
import { StatusLabel, TONE_STYLES } from './StatusIndicator';
import { useHandoffStore } from '../state/HandoffStore';

interface HandoffCardProps {
  handoff: HandoffItem;
  onOpen: (id: string) => void;
  variant?: 'grid' | 'list';
  /**
   * Which price the card advertises. `/rent` lists rent-capable items, so it must show
   * the per-unit price even for a listing that can also be sold; without this a renter
   * sees the sale price on a rental page.
   */
  priceView?: 'sale' | 'rent';
}

export function HandoffCard({
  handoff,
  onOpen,
  variant = 'grid',
  priceView = 'sale',
}: HandoffCardProps) {
  const { assetLabel } = useHandoffStore();
  const [imgFailed, setImgFailed] = useState(false);
  const breakdown = calculateFeeBreakdown(handoff.priceRusd);
  const rentView = priceView === 'rent' || listingMode(handoff) === 'RENT';
  const displayPrice = rentView
    ? (handoff.rentPriceRusd ?? handoff.priceRusd)
    : handoff.priceRusd;
  // Metered units pay the full rental price: there is no seller fee to net out.
  const displayBreakdown = calculateFeeBreakdown(displayPrice);
  const presentation = getStatePresentation(
    handoff.status,
    handoff.order,
    breakdown.amountFormatted,
    handoff.order?.errorScenario ?? 'NONE'
  );
  const code = getShortVerificationCode(handoff.id, handoff.order?.id);
  const toneStyle = TONE_STYLES[presentation.tone];

  if (variant === 'list') {
    return (
      <button
        type="button"
        onClick={() => onOpen(handoff.id)}
        className="w-full text-left rounded-[16px] bg-white hover:bg-[#F7F7F7] shadow-[0_2px_10px_rgba(0,0,0,0.06)] transition-all p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 focus-visible:outline-2 focus-visible:outline-[#9E3300]"
      >
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-3">
            <StatusLabel tone={presentation.tone} label={presentation.handoffBadge} />
            <span className="font-mono text-xs text-[#525252] truncate tabular-nums">
              {formatMeetupWindow(handoff.meetupStartsAt, handoff.meetupEndsAt)}
            </span>
          </div>
          <div className="font-display text-base font-bold text-[#181818] truncate">
            {handoff.title}
          </div>
          <div className="text-xs text-[#525252] flex items-center gap-1.5 truncate">
            <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">{handoff.meetupPlace}</span>
          </div>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
          <div className="text-right">
            <div className="font-display text-lg font-extrabold text-[#181818] tabular-nums">
              {displayPrice}{' '}
              <span className="font-mono text-xs font-medium text-[#525252]">{assetLabel}</span>
            </div>
            <div className="font-mono text-xs text-[#525252] tabular-nums">
              {rentView
                ? 'per unit · no deposit'
                : `Net ${displayBreakdown.netFormatted} ${assetLabel}`}
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-[#9E3300]" aria-hidden="true" />
        </div>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => onOpen(handoff.id)}
      className="group w-full text-left flex flex-col gap-3 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#9E3300] rounded-[18px]"
    >
      {/* Square Stickers.Gallery Tile */}
      <div className="aspect-square w-full rounded-[18px] bg-white overflow-hidden relative sticker-card">
        {handoff.imageUrl && !imgFailed ? (
          <img
            src={handoff.imageUrl}
            alt={handoff.title}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center gap-2 p-6 bg-[#F3F3F3] text-[#454545]">
            <Package className="w-8 h-8" aria-hidden="true" />
            <span className="text-xs font-semibold text-center line-clamp-2 max-w-[200px] break-words">
              {handoff.title}
            </span>
          </div>
        )}

        {/* Single Tactile Die-Cut Status Sticker in Top-Left Corner */}
        <span
          className={`absolute top-3 left-3 inline-flex items-center rounded-[10px] px-2.5 py-1 font-condensed text-xs font-extrabold uppercase tracking-wider sticker-cutout-sm -rotate-2 group-hover:rotate-0 transition-transform ${toneStyle.stickerBg} ${toneStyle.stickerText}`}
        >
          {presentation.handoffBadge}
        </span>

        {/* Price Sticker in Bottom-Right */}
        <span className="absolute bottom-3 right-3 inline-flex items-baseline gap-1 rounded-[10px] bg-white px-2.5 py-1 font-mono text-xs font-bold text-[#181818] shadow-md tabular-nums">
          <span>{displayPrice}</span>
          <span className="text-[11px] text-[#525252]">
            {assetLabel}
            {rentView ? ' /unit' : ''}
          </span>
        </span>
      </div>

      {/* Crisp Borderless Condensed Caption Directly Underneath (stickers.gallery style) */}
      <div className="px-1 space-y-0.5">
        <div className="flex items-baseline justify-between gap-2 font-condensed text-sm uppercase tracking-wide leading-snug">
          <h3 className="font-extrabold text-[#181818] truncate">
            {handoff.title}
          </h3>
          <span className="font-mono text-[11px] text-[#525252] shrink-0">
            #{code}
          </span>
        </div>
        <div className="font-condensed text-xs font-semibold uppercase tracking-wide text-[#525252] truncate tabular-nums">
          {handoff.meetupPlace} · {formatMeetupWindow(handoff.meetupStartsAt, handoff.meetupEndsAt)}
        </div>
      </div>
    </button>
  );
}
