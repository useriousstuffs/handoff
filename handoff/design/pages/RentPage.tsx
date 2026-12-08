import { useMemo } from 'react';
import { ArrowRight, Clock, Timer, Wallet } from 'lucide-react';
import { canRent } from '../domain/escrow';
import { useHandoffStore } from '../state/HandoffStore';
import { HandoffCard } from '../components/HandoffCard';
import { EmptyReceiptIllustration } from '../components/SealMark';
import { VinylSticker } from '../components/StickerArt';

interface RentPageProps {
  onNavigate: (path: string) => void;
}

/**
 * Rental entry point. Any open listing can be metered: the renter authorises units and each
 * unit is one invoice-free Fiber payment to the owner. Metered units pay the full listing
 * price — the seller fee applies to escrow releases only.
 */
export function RentPage({ onNavigate }: RentPageProps) {
  const { handoffs, assetLabel, feeBps } = useHandoffStore();
  const rentable = useMemo(
    () => handoffs.filter((entry) => entry.status === 'OPEN' && canRent(entry)),
    [handoffs]
  );
  const featured = rentable[0];
  const featuredRent = featured ? (featured.rentPriceRusd ?? featured.priceRusd) : '0';

  return (
    <div className="space-y-16 sm:space-y-20 pb-8">
      <section className="pt-4 sm:pt-8">
        <div className="mx-auto max-w-[1360px] px-4 sm:px-8 space-y-8">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-sans text-[13px] font-semibold tracking-normal text-[#3F3F3F]">
            <span className="inline-flex items-center gap-1.5 text-[#181818]">
              <Timer className="w-4 h-4 text-[#1842B6]" aria-hidden="true" />
              <span>Meter mode</span>
            </span>
            <span aria-hidden="true">·</span>
            <span>Live on CKB testnet</span>
            <span aria-hidden="true">·</span>
            <span>No deposit, no refund step</span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <h1
                  className="font-display font-extrabold tracking-tight text-[#181818] leading-[1.04]"
                  style={{ fontSize: 'clamp(2.25rem, 4vw, 3.6rem)', textWrap: 'balance' }}
                >
                  Rent it by the unit.
                </h1>
                <p className="text-base sm:text-lg leading-relaxed text-[#383838] max-w-[54ch]">
                  The owner keeps the gear; the renter pays for use. Every unit is one
                  invoice-free Fiber payment, so there is no deposit to post, no refund to chase
                  and no invoice per tick. The meter stops at the authorised cap — or the moment
                  the renter stops it.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5">
                {featured && (
                  <button
                    type="button"
                    onClick={() => onNavigate(`/h/${featured.id}`)}
                    className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-[14px] bg-[#B23C00] px-6 py-3 font-condensed text-base font-extrabold uppercase tracking-wider text-white sticker-cutout-sm hover:bg-[#9A3300] active:scale-[0.98] transition-all whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#181818]"
                  >
                    <span>Open a listing to meter</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onNavigate('/sell')}
                  className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-[14px] bg-white px-6 py-3 text-sm font-bold text-[#181818] shadow-[0_2px_10px_rgba(0,0,0,0.08)] hover:bg-[#F3F3F3] transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#9E3300]"
                >
                  <Wallet className="w-4 h-4 text-[#9E3300]" aria-hidden="true" />
                  <span>List something for rent</span>
                </button>
              </div>
            </div>

            <div className="lg:col-span-6 rounded-[20px] bg-white p-5 sm:p-6 shadow-[0_6px_20px_rgba(0,0,0,0.07)] space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="font-condensed text-xs font-extrabold uppercase tracking-wider text-[#525252]">
                  Meter maths · live listing
                </span>
                <Clock className="w-4 h-4 text-[#1842B6]" aria-hidden="true" />
              </div>

              {featured ? (
                <div className="space-y-3">
                  <div className="font-display text-lg font-bold text-[#181818]">
                    {featured.title}
                  </div>
                  <dl className="divide-y divide-[#EAEAEA] text-sm">
                    <div className="flex items-center justify-between gap-3 py-2">
                      <dt className="text-[#525252]">Price per unit</dt>
                      <dd className="font-mono font-bold text-[#181818] tabular-nums">
                        {featuredRent} {assetLabel}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3 py-2">
                      <dt className="text-[#525252]">Four units</dt>
                      <dd className="font-mono font-bold text-[#181818] tabular-nums">
                        {(Number(featuredRent.replace(/,/g, '')) * 4).toFixed(2)} {assetLabel}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3 py-2">
                      <dt className="text-[#525252]">Platform fee on metered units</dt>
                      <dd className="font-mono font-bold text-[#0B6E3D]">0</dd>
                    </div>
                    <div className="flex items-center justify-between gap-3 py-2">
                      <dt className="text-[#525252]">Escrow fee (sales only)</dt>
                      <dd className="font-mono font-bold text-[#181818] tabular-nums">
                        {feeBps / 100}%
                      </dd>
                    </div>
                  </dl>
                  <p className="text-xs leading-relaxed text-[#525252]">
                    Metered units pay the full listing price straight to the owner. The{' '}
                    {feeBps / 100}% fee applies when a buyer releases an escrow hold, not per
                    metered unit.
                  </p>
                </div>
              ) : (
                <p className="text-sm text-[#454545]">
                  No open listings right now. Create one and it can be sold in escrow or metered
                  by the unit — the same link does both.
                </p>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* How metering works */}
      <section className="mx-auto max-w-[1360px] px-4 sm:px-8 space-y-6">
        <div className="space-y-1 max-w-2xl">
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#181818]">
            How a meter settles
          </h2>
          <p className="text-sm sm:text-base text-[#454545]">
            Three steps, and the money only moves while the meter runs.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 rounded-[20px] bg-white p-6 sm:p-8 shadow-[0_4px_16px_rgba(0,0,0,0.06)]">
          <div className="space-y-2">
            <div className="font-condensed text-xs font-extrabold uppercase tracking-wider text-[#1842B6] tabular-nums">
              01. Authorise units
            </div>
            <h3 className="font-display text-lg font-bold text-[#181818]">
              Say how many units
            </h3>
            <p className="text-sm leading-relaxed text-[#454545]">
              The renter picks a number of units on the listing. One unit costs the listing price,
              and the total is the most the meter can ever move.
            </p>
          </div>
          <div className="space-y-2">
            <div className="font-condensed text-xs font-extrabold uppercase tracking-wider text-[#0B6E3D] tabular-nums">
              02. Use it
            </div>
            <h3 className="font-display text-lg font-bold text-[#181818]">
              Each unit is one payment
            </h3>
            <p className="text-sm leading-relaxed text-[#454545]">
              Every unit sends one invoice-free Fiber payment from the renter to the owner. The
              server allows only one tick at a time, so a double click cannot pay twice.
            </p>
          </div>
          <div className="space-y-2">
            <div className="font-condensed text-xs font-extrabold uppercase tracking-wider text-[#9E3300] tabular-nums">
              03. Stop
            </div>
            <h3 className="font-display text-lg font-bold text-[#181818]">
              Nothing to refund
            </h3>
            <p className="text-sm leading-relaxed text-[#454545]">
              Stop the meter, or let it reach the cap. Nothing was locked up front, so there is no
              refund step and no deposit to chase.
            </p>
          </div>
        </div>
      </section>
      {/* Rentable listings */}
      <section className="mx-auto max-w-[1360px] px-4 sm:px-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#181818]">
              Available to rent
            </h2>
            <p className="text-sm text-[#454545]">
              Every open listing can be metered — open one and press <strong>Start meter</strong>.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <VinylSticker label="No deposit" color="periwinkle" rotateClass="-rotate-2" />
            <VinylSticker label="Pay only for what ran" color="mint" rotateClass="rotate-2" />
          </div>
        </div>

        {rentable.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {rentable.map((handoff) => (
              <HandoffCard
                key={handoff.id}
                handoff={handoff}
                priceView="rent"
                onOpen={(id) => onNavigate(`/h/${id}`)}
              />
            ))}
          </div>
        ) : (
          <div className="rounded-[20px] bg-white p-8 sm:p-10 shadow-[0_2px_10px_rgba(0,0,0,0.05)] flex flex-col items-center text-center gap-3">
            <EmptyReceiptIllustration className="w-24 h-24" />
            <h3 className="font-display text-lg font-bold text-[#181818]">
              Nothing is listed right now
            </h3>
            <p className="text-sm text-[#454545] max-w-md">
              Create a handoff link and it works both ways: buyers can lock it in escrow, and
              renters can meter it by the unit.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('/sell')}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-[12px] bg-[#B23C00] px-5 py-2.5 font-condensed text-sm font-extrabold uppercase tracking-wider text-white hover:bg-[#9A3300]"
            >
              Create handoff link
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        )}
      </section>

      {/* Limits, stated plainly */}
      <section className="mx-auto max-w-[1360px] px-4 sm:px-8">
        <div className="rounded-[20px] bg-white p-6 sm:p-7 shadow-[0_2px_10px_rgba(0,0,0,0.05)] space-y-3">
          <h2 className="font-display text-lg font-bold text-[#181818]">
            What metering does not do
          </h2>
          <ul className="space-y-2 text-sm leading-relaxed text-[#454545]">
            <li>
              <strong className="text-[#181818]">It is not a clock.</strong> One unit is one
              listing price; there is no per-minute timer, so agree what a unit means before you
              start.
            </li>
            <li>
              <strong className="text-[#181818]">Ticks are irreversible.</strong> There is no
              invoice to cancel, which is why the cap is enforced on the server and the meter
              stops itself at the authorised total.
            </li>
            <li>
              <strong className="text-[#181818]">Sold means sold.</strong> A listing that has been
              released in escrow can no longer be metered; both modes share one listing.
            </li>
            <li>
              <strong className="text-[#181818]">Testnet topology.</strong> In this demo the
              renter side is a platform-hosted Fiber node, labelled as such in the interface.
            </li>
          </ul>
        </div>
      </section>
    </div>
  );
}
