import { useEffect, useState } from 'react';
import { ArrowLeft, Calendar, MapPin, Package, ShieldCheck, User } from 'lucide-react';
import {
  calculateFeeBreakdown,
  canRent,
  canSell,
  formatMeetupWindow,
  getStatePresentation,
  listingMode,
} from '../domain/escrow';
import { useHandoffStore } from '../state/HandoffStore';
import { EscrowReceiptCard } from '../components/EscrowReceiptCard';
import { EditListingPanel } from '../components/EditListingPanel';
import { MeterPanel } from '../components/MeterPanel';
import { PayoutPanel } from '../components/PayoutPanel';
import { ProofDrawer } from '../components/ProofDrawer';
import { EmptyReceiptIllustration } from '../components/SealMark';

interface BuyerHandoffPageProps {
  handoffId: string;
  initialViewRole?: 'buyer' | 'seller';
  onNavigate: (path: string) => void;
}

export function BuyerHandoffPage({
  handoffId,
  initialViewRole = 'buyer',
  onNavigate,
}: BuyerHandoffPageProps) {
  const { getHandoff, demoMode, assetLabel } = useHandoffStore();
  const [viewRole, setViewRole] = useState<'buyer' | 'seller'>(initialViewRole);
  const [imgFailed, setImgFailed] = useState(false);
  // Serverless hosts write uploads to ephemeral storage, so a stored reference
  // can outlive its file. Drop the thumbnail instead of showing a broken icon.
  const [failedThumbs, setFailedThumbs] = useState<number[]>([]);

  useEffect(() => {
    setViewRole(initialViewRole);
  }, [initialViewRole, handoffId]);

  const handoff = getHandoff(handoffId);
  const [activeImage, setActiveImage] = useState(0);

  useEffect(() => {
    setActiveImage(0);
    setFailedThumbs([]);
  }, [handoffId]);

  if (!handoff) {
    return (
      <div className="mx-auto max-w-[800px] px-4 sm:px-6 py-16">
        <div className="rounded-[20px] bg-white shadow-[0_8px_24px_rgba(0,0,0,0.08)] p-10 flex flex-col items-center text-center gap-4">
          <EmptyReceiptIllustration className="w-12 h-12 text-[#525252]" />
          <div className="space-y-1">
            <h1 className="font-display text-xl font-bold text-[#181818]">
              Handoff not found
            </h1>
            <p className="text-sm text-[#525252]">
              This handoff link does not exist or was cleared from local demo storage.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="min-h-[44px] px-4 py-2 rounded-[12px] bg-[#EFEFEF] text-sm font-semibold text-[#181818] hover:bg-[#E2E2E2]"
            >
              Browse live handoffs
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/sell')}
              className="min-h-[44px] px-4 py-2 rounded-[12px] bg-[#B23C00] text-sm font-bold text-white"
            >
              Create handoff
            </button>
          </div>
        </div>
      </div>
    );
  }

  const breakdown = calculateFeeBreakdown(handoff.priceRusd);
  const sellable = canSell(handoff);
  const rentable = canRent(handoff);
  const orderActive =
    handoff.order?.status === 'AWAITING_PAYMENT' || handoff.order?.status === 'HELD';
  // Name the most actionable reason first: an active hold is temporary and fixable, a
  // sold/closed listing is not.
  const editBlocked = orderActive
    ? 'A buyer is currently holding this listing, so the terms are locked until that order finishes or is cancelled.'
    : handoff.status !== 'OPEN'
      ? `This listing is ${
          handoff.status === 'SOLD'
            ? 'sold'
            : handoff.status === 'RESERVED'
              ? 'reserved'
              : 'closed'
        } and can no longer be edited.`
      : null;
  const gallery = handoff.images?.length
    ? handoff.images
    : handoff.imageUrl
      ? [handoff.imageUrl]
      : [];
  const galleryImage = gallery[activeImage] ?? gallery[0];
  const errorScenario = handoff.order?.errorScenario ?? 'NONE';
  const presentation = getStatePresentation(
    handoff.status,
    handoff.order,
    breakdown.amountFormatted,
    errorScenario,
    demoMode
  );

  return (
    <div className="mx-auto max-w-[1360px] px-4 sm:px-8 pt-6 pb-10 space-y-6">
      <div>
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="inline-flex min-h-[40px] items-center gap-2 text-sm font-bold text-[#383838] hover:text-[#181818] transition-colors rounded-[10px] pr-2 focus-visible:outline-2 focus-visible:outline-[#9E3300]"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>All handoffs</span>
        </button>
      </div>

      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-condensed text-xs font-bold uppercase tracking-wider text-[#454545]">
          <span className="font-mono text-[#181818]">{handoff.id}</span>
          <span aria-hidden="true">·</span>
          <span>Seller {handoff.sellerAlias}</span>
          <span aria-hidden="true">·</span>
          <span className="text-[#9E3300]">Testnet demo</span>
        </div>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#181818] leading-tight break-words">
          {handoff.title}
        </h1>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="order-1 lg:order-2 lg:col-span-5 lg:sticky lg:top-20 space-y-6">
          {sellable ? (
            <EscrowReceiptCard
              handoff={handoff}
              viewRole={viewRole}
              onChangeRole={setViewRole}
            />
          ) : (
            <section className="rounded-[18px] bg-white p-5 sm:p-6 shadow-[0_2px_10px_rgba(0,0,0,0.06)] space-y-2">
              <div className="font-condensed text-xs font-extrabold uppercase tracking-wider text-[#1842B6]">
                Rent-only listing
              </div>
              <h2 className="font-display text-lg font-bold text-[#181818]">
                This link is metered
              </h2>
              <p className="text-sm leading-relaxed text-[#454545]">
                There is no escrow on this listing. Start the meter below: each unit is one{' '}
                {assetLabel} payment straight to the owner, nothing is locked up front, and the
                meter stops at the cap you authorise.
              </p>
            </section>
          )}

          {/* Sits next to the receipt so the seller sees where the money goes. */}
          {sellable && viewRole === 'seller' && (
            <PayoutPanel
              handoffId={handoff.id}
              {...(handoff.payoutInvoice ? { payoutInvoice: handoff.payoutInvoice } : {})}
              {...(handoff.order?.payoutPaymentHash
                ? { payoutPaymentHash: handoff.order.payoutPaymentHash }
                : {})}
              {...(handoff.order?.errorMessage ? { lastError: handoff.order.errorMessage } : {})}
            />
          )}

          {viewRole === 'seller' && (
            <EditListingPanel
              handoffId={handoff.id}
              mode={listingMode(handoff)}
              salePrice={sellable ? handoff.priceRusd : ''}
              rentPrice={handoff.rentPriceRusd ?? ''}
              blockedReason={editBlocked}
            />
          )}
        </div>

        <div className="order-2 lg:order-1 lg:col-span-7 space-y-6">
          <section
            aria-label="Meetup and item details"
            className="rounded-[20px] bg-white shadow-[0_6px_20px_rgba(0,0,0,0.06)] overflow-hidden"
          >
            {gallery.length > 0 && galleryImage && !imgFailed ? (
              <div>
                <div className="aspect-[16/9] w-full bg-[#181818]">
                  <img
                    src={galleryImage}
                    alt={handoff.title}
                    referrerPolicy="no-referrer"
                    onError={() => setImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                </div>
                {gallery.length > 1 && (
                  <div className="flex gap-2 overflow-x-auto bg-white px-3 py-3 border-b border-[#EAEAEA]">
                    {gallery.map((src, index) =>
                      failedThumbs.includes(index) ? null : (
                        <button
                          key={`${src}-${index}`}
                          type="button"
                          onClick={() => setActiveImage(index)}
                          aria-label={`Show photo ${index + 1} of ${gallery.length}`}
                          aria-pressed={index === activeImage}
                          className={`h-16 w-24 shrink-0 overflow-hidden rounded-[8px] border transition-opacity ${
                            index === activeImage
                              ? 'border-[#181818] ring-2 ring-[#9E3300]'
                              : 'border-[#E2E2E2] opacity-75 hover:opacity-100'
                          }`}
                        >
                          <img
                            src={src}
                            alt=""
                            referrerPolicy="no-referrer"
                            onError={() => setFailedThumbs((prev) => (prev.includes(index) ? prev : [...prev, index]))}
                            className="h-full w-full object-cover"
                          />
                        </button>
                      )
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="py-8 px-6 border-b border-[#EAEAEA] bg-[#F5F5F5] flex items-center gap-3 text-[#454545]">
                <Package className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span className="text-xs font-medium">
                  Physical item listed for in-person inspection
                </span>
              </div>
            )}

            <div className="p-5 sm:p-6 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 font-condensed text-xs font-bold uppercase tracking-wider text-[#525252]">
                    <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Meetup place</span>
                  </div>
                  <div className="text-sm font-bold text-[#181818]">
                    {handoff.meetupPlace}
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 font-condensed text-xs font-bold uppercase tracking-wider text-[#525252]">
                    <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Meetup window</span>
                  </div>
                  <div className="font-mono text-sm font-bold text-[#181818] tabular-nums">
                    {formatMeetupWindow(
                      handoff.meetupStartsAt,
                      handoff.meetupEndsAt
                    )}
                  </div>
                </div>
              </div>

              {handoff.description && (
                <div className="ledger-rule pt-4 space-y-1.5">
                  <div className="font-condensed text-xs font-bold uppercase tracking-wider text-[#525252]">
                    Item notes
                  </div>
                  <p className="text-sm leading-relaxed text-[#262626] break-words">
                    {handoff.description}
                  </p>
                </div>
              )}

              <div className="ledger-rule pt-4 flex items-start gap-3">
                <ShieldCheck
                  className="w-4 h-4 text-[#0B6E3D] shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div className="space-y-1 text-xs leading-relaxed text-[#454545]">
                  <div className="font-bold text-[#181818]">
                    Inspect before you release
                  </div>
                  <p>
                    Meet in a well-lit public place. Verify serial numbers, seals, or device functionality before confirming release. Testnet demo: the escrow service holds the funds until you release them.
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs text-[#525252] pt-1">
                <span className="inline-flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Seller {handoff.sellerAlias}</span>
                </span>
                <span className="font-mono">
                  Order: {handoff.order ? handoff.order.id : 'None yet'}
                </span>
              </div>
            </div>
          </section>

          <ProofDrawer
            order={handoff.order}
            presentation={presentation}
            sellerFeeRusd={breakdown.feeFormatted}
            forceCopyFailure={errorScenario === 'COPY_FAILED'}
          />

          <MeterPanel
            handoffId={handoff.id}
            enabled={
              rentable && (handoff.status === 'OPEN' || handoff.status === 'RESERVED')
            }
          />
        </div>
      </div>
    </div>
  );
}
