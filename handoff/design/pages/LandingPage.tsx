import { useMemo, useState } from 'react';
import { ArrowRight, Lock, ShieldCheck, Timer } from 'lucide-react';
import { calculateFeeBreakdown, feePercentLabel } from '../domain/escrow';
import { useHandoffStore } from '../state/HandoffStore';
import { HandoffCard } from '../components/HandoffCard';
import { EmptyReceiptIllustration } from '../components/SealMark';
import { TONE_STYLES } from '../components/StatusIndicator';
import { HandoffWordmarkSvg, VinylSticker } from '../components/StickerArt';

interface LandingPageProps {
  onNavigate: (path: string) => void;
}

type FilterTab = 'ALL' | 'OPEN' | 'RESERVED' | 'SOLD';
type HeroStage = 'LOCK' | 'INSPECT' | 'RELEASE' | 'CANCEL' | 'METER';

function buildHeroStages(assetLabel: string, feeBps: number, holdWindowHours: number): Record<
  HeroStage,
  {
    tab: string;
    tone: 'amber' | 'mint' | 'blue' | 'neutral';
    buyerText: string;
    sellerText: string;
  }
> {
  // Worked example for the preview: 5 units minus the configured seller fee.
  const netAfterFee = (5 * (10_000 - feeBps)) / 10_000;
  const netLabel = netAfterFee.toFixed(2).replace(/\.?0+$/, '');
  return {
  LOCK: {
    tab: '01. Lock',
    tone: 'amber',
    buyerText: `Locks 5 ${assetLabel} in a ${holdWindowHours}h hold invoice. Money has not gone to the seller.`,
    sellerText: 'Sees hold created. Waits for lock confirmation before leaving for meetup.',
  },
  INSPECT: {
    tab: '02. Inspect',
    tone: 'mint',
    buyerText: 'Meets in person, checks the item, and keeps the Cancel & refund exit open.',
    sellerText: 'Sees “Funds secured, not captured.” Meets knowing the buyer has the funds.',
  },
  RELEASE: {
    tab: '03. Release',
    tone: 'blue',
    buyerText: 'Taps Release and confirms finality. Settlement clears in seconds.',
    sellerText: `Receives ${netLabel} ${assetLabel} net (${feeBps / 100}% seller fee) immediately on release.`,
  },
  CANCEL: {
    tab: 'Cancel',
    tone: 'neutral',
    buyerText: 'Deal fell through? Taps Cancel and refund—100% returns without a ticket.',
    sellerText: 'Sees hold closed cleanly; listing re-opens for the next buyer.',
  },
    METER: {
      tab: 'Meter',
      tone: 'blue',
      buyerText: `Renting instead? Authorises units. Each unit is one small ${assetLabel} payment, and the meter stops at the cap — nothing is prepaid.`,
      sellerText: 'Sees units land one by one. No deposit and no refund request: paid for what actually ran.',
    },
  };
}

export function LandingPage({ onNavigate }: LandingPageProps) {
  const { handoffs, assetLabel, feeBps, holdWindowHours } = useHandoffStore();
  const [filter, setFilter] = useState<FilterTab>('ALL');
  const [heroStage, setHeroStage] = useState<HeroStage>('INSPECT');

  const featured = useMemo(() => {
    return (
      handoffs.find((h) => h.id === 'h-coldcard-5') ||
      handoffs.find((h) => h.status === 'OPEN') ||
      handoffs[0]
    );
  }, [handoffs]);

  const filteredHandoffs = useMemo(() => {
    if (filter === 'ALL') return handoffs;
    return handoffs.filter((h) => h.status === filter);
  }, [handoffs, filter]);

  const featuredBreakdown = featured
    ? calculateFeeBreakdown(featured.priceRusd)
    : null;

  const stageInfo = buildHeroStages(assetLabel, feeBps, holdWindowHours)[heroStage];
  const heroStages = buildHeroStages(assetLabel, feeBps, holdWindowHours);
  const stageStyle = TONE_STYLES[stageInfo.tone];

  return (
    <div className="space-y-16 sm:space-y-20 pb-8">
      {/* Marketing Hero: Monumental Die-Cut Wordmark + Two-Column Proposition */}
      <section className="pt-4 sm:pt-8">
        <div className="mx-auto max-w-[1360px] px-4 sm:px-8 space-y-8">
          {/* Quiet Disclosure Kicker */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-sans text-[13px] font-semibold tracking-normal text-[#3F3F3F]">
              <span className="inline-flex items-center gap-1.5 text-[#181818]">
                <ShieldCheck className="w-4 h-4 text-[#0B6E3D]" aria-hidden="true" />
                <span>Testnet demo</span>
              </span>
              <span aria-hidden="true">·</span>
              <span>Platform-hosted escrow node</span>
              <span aria-hidden="true">·</span>
              <span>Simulated demo wallet</span>
            </div>

            <div className="hidden md:flex items-center gap-3">
              <VinylSticker
                label="Locked ≠ Sent"
                color="mint"
                rotateClass="-rotate-2"
                onClick={() => setHeroStage('INSPECT')}
              />
              <VinylSticker
                label={`${feeBps / 100}% Seller Fee`}
                color="canary"
                rotateClass="rotate-2"
                onClick={() => onNavigate('/sell')}
              />
            </div>
          </div>

          {/* Monumental Stickers.Gallery Style Die-Cut Banner */}
          <div className="relative py-1">
            <HandoffWordmarkSvg variant="hero" className="w-full h-auto" />
          </div>

          {/* Editorial Proposition + Interactive Carbon-Copy Stage Check */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <h1
                  className="font-display font-extrabold tracking-tight text-[#181818] leading-[1.04]"
                  style={{
                    fontSize: 'clamp(2.25rem, 4vw, 3.6rem)',
                    textWrap: 'balance',
                  }}
                >
                  Inspect first. Pay safe.
                </h1>
                <p className="text-base sm:text-lg leading-relaxed text-[#383838] max-w-[54ch]">
                  Escrow for in-person resale — or rent the same item by the unit. Lock {assetLabel} in
                  a Fiber hold invoice before you meet and release it after inspecting; when you would
                  rather rent than sell, the meter pays per unit with invoice-free Fiber payments.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5">
                <button
                  type="button"
                  onClick={() => onNavigate('/sell')}
                  className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-[14px] bg-[#B23C00] px-6 py-3 font-condensed text-base font-extrabold uppercase tracking-wider text-white sticker-cutout-sm hover:bg-[#9A3300] active:scale-[0.98] transition-all whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#181818]"
                >
                  <span>Create handoff link</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
                {featured && (
                  <button
                    type="button"
                    onClick={() => onNavigate(`/h/${featured.id}`)}
                    className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-[14px] bg-white px-6 py-3 text-sm font-bold text-[#181818] shadow-[0_2px_10px_rgba(0,0,0,0.08)] hover:bg-[#F3F3F3] transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#9E3300]"
                  >
                    <Lock className="w-4 h-4 text-[#9E3300]" aria-hidden="true" />
                    <span>Try {featuredBreakdown?.amountFormatted} {assetLabel} live demo</span>
                  </button>
                )}
              </div>
            </div>

            {/* Interactive Two-Party Escrow State Card */}
            <div className="lg:col-span-6 rounded-[20px] bg-white p-5 sm:p-6 shadow-[0_6px_20px_rgba(0,0,0,0.07)] flex flex-col justify-between gap-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="font-condensed text-xs font-extrabold uppercase tracking-wider text-[#525252]">
                  Locked ≠ Sent · Carbon-copy state check
                </span>
                <div
                  role="tablist"
                  aria-label="Preview escrow stage"
                  className="grid grid-cols-2 sm:inline-flex w-full sm:w-auto items-center gap-1 rounded-[10px] bg-[#ECECEC] p-1"
                >
                  {(Object.keys(heroStages) as HeroStage[]).map((key) => (
                    <button
                      key={key}
                      type="button"
                      role="tab"
                      aria-selected={heroStage === key}
                      onClick={() => setHeroStage(key)}
                      className={`min-h-[34px] sm:min-h-[30px] px-2.5 rounded-[7px] text-xs font-bold transition-colors whitespace-nowrap text-center ${
                        heroStage === key
                          ? 'bg-white text-[#181818] shadow-xs'
                          : 'text-[#525252] hover:text-[#181818]'
                      }`}
                    >
                      {heroStages[key].tab}
                    </button>
                  ))}
                </div>
              </div>

              <div
                className={`rounded-[14px] border px-4 py-4 grid grid-cols-1 sm:grid-cols-2 gap-4 ${stageStyle.surface} ${stageStyle.border}`}
              >
                <div className="space-y-1">
                  <div className={`font-condensed text-xs font-extrabold uppercase tracking-wider ${stageStyle.text}`}>
                    Buyer copy
                  </div>
                  <p className="text-sm leading-relaxed text-[#181818]">
                    {stageInfo.buyerText}
                  </p>
                </div>
                <div className="space-y-1 sm:border-l sm:border-black/10 sm:pl-4">
                  <div className={`font-condensed text-xs font-extrabold uppercase tracking-wider ${stageStyle.text}`}>
                    Seller copy
                  </div>
                  <p className="text-sm leading-relaxed text-[#181818]">
                    {stageInfo.sellerText}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Two ways to settle: escrow for a sale, meter for a rental */}
      <section
        id="section-two-modes"
        className="mx-auto max-w-[1360px] px-4 sm:px-8 space-y-6"
      >
        <div className="space-y-1 max-w-2xl">
          <div className="font-condensed text-xs font-extrabold uppercase tracking-wider text-[#9E3300]">
            Two ways to settle
          </div>
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#181818]">
            Buy it outright, or rent it by the unit
          </h2>
          <p className="text-sm sm:text-base text-[#454545]">
            One listing, one Fiber channel. The payment primitive changes: a hold invoice for a
            sale, invoice-free keysend payments for a rental.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="rounded-[20px] bg-white p-6 sm:p-7 shadow-[0_2px_10px_rgba(0,0,0,0.05)] flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="font-condensed text-xs font-extrabold uppercase tracking-wider text-[#0B6E3D]">
                    Sell it now
                  </div>
                  <h3 className="font-display text-xl font-bold text-[#181818]">
                    Escrow with a hold invoice
                  </h3>
                </div>
                <Lock className="w-5 h-5 shrink-0 text-[#0B6E3D]" aria-hidden="true" />
              </div>
              <ul className="space-y-2 text-sm leading-relaxed text-[#454545]">
                <li>
                  The buyer locks the full price before leaving home; the seller sees funds
                  secured, not captured.
                </li>
                <li>Inspect the item in person, then release — settlement is final in seconds.</li>
                <li>Not as described? Cancel returns 100% of the {assetLabel}.</li>
              </ul>
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <VinylSticker label="Funds secured, not captured" color="mint" rotateClass="-rotate-1" />
              <VinylSticker label="Instant refund" color="canary" rotateClass="rotate-1" />
            </div>
          </div>

          <div className="rounded-[20px] bg-white p-6 sm:p-7 shadow-[0_2px_10px_rgba(0,0,0,0.05)] flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="font-condensed text-xs font-extrabold uppercase tracking-wider text-[#1842B6]">
                    Rent it by the unit
                  </div>
                  <h3 className="font-display text-xl font-bold text-[#181818]">
                    Meter with invoice-free payments
                  </h3>
                </div>
                <Timer className="w-5 h-5 shrink-0 text-[#1842B6]" aria-hidden="true" />
              </div>
              <ul className="space-y-2 text-sm leading-relaxed text-[#454545]">
                <li>
                  The renter authorises a number of units; each unit is one small {assetLabel}{' '}
                  payment straight to the seller.
                </li>
                <li>Nothing is locked up front and there is no deposit — stop the meter when done.</li>
                <li>
                  The cap is enforced on the server, so the seller cannot overcharge and the renter
                  cannot overrun.
                </li>
              </ul>
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <VinylSticker label="No deposit" color="periwinkle" rotateClass="-rotate-1" />
              <VinylSticker label="Pay only for what ran" color="mint" rotateClass="rotate-1" />
            </div>
          </div>
        </div>

        <p className="text-xs text-[#525252]">
          Metering is live on every open listing: open one and press <strong>Start meter</strong>.
          Each unit is a real Fiber payment, not a simulated counter.
        </p>
      </section>

      {/* Primary Gallery Grid: Live Handoffs (Stickers.Gallery Visual Heart) */}
      <section id="section-live-handoffs" className="mx-auto max-w-[1360px] px-4 sm:px-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#181818]">
              Live handoffs
            </h2>
            <p className="text-sm text-[#454545]">
              Open any listing to buy it in escrow, rent it by the unit, and inspect the live
              proof voucher.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Filter handoffs by status"
            className="inline-flex flex-wrap max-w-full items-center gap-1 p-1 rounded-[12px] bg-[#E5E5E5] self-start sm:self-auto"
          >
            {(
              [
                { key: 'ALL', label: 'All' },
                { key: 'OPEN', label: 'Open' },
                { key: 'RESERVED', label: 'In escrow' },
                { key: 'SOLD', label: 'Settled' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={filter === tab.key}
                onClick={() => setFilter(tab.key)}
                className={`min-h-[36px] px-3.5 rounded-[9px] font-condensed text-xs font-extrabold uppercase tracking-wider transition-colors whitespace-nowrap ${
                  filter === tab.key
                    ? 'bg-white text-[#181818] shadow-xs'
                    : 'text-[#525252] hover:text-[#181818]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {filteredHandoffs.length === 0 ? (
          <div className="rounded-[20px] bg-white p-10 flex flex-col items-center text-center gap-3 shadow-xs">
            <EmptyReceiptIllustration className="w-12 h-12 text-[#525252]" />
            <div className="font-display text-base font-bold text-[#181818]">
              No handoffs match this filter
            </div>
            <p className="text-sm text-[#525252] max-w-md">
              Create a new listing on the seller desk or switch back to all handoffs.
            </p>
            <div className="flex items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => setFilter('ALL')}
                className="min-h-[44px] px-4 py-2 rounded-[12px] bg-[#EFEFEF] text-sm font-semibold text-[#181818] hover:bg-[#E2E2E2]"
              >
                Show all handoffs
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
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {filteredHandoffs.map((item) => (
              <HandoffCard
                key={item.id}
                handoff={item}
                onOpen={(id) => onNavigate(`/h/${id}`)}
              />
            ))}
          </div>
        )}
      </section>

      {/* Proof Bar + How Handoff Works */}
      <section id="section-how-it-works" className="mx-auto max-w-[1360px] px-4 sm:px-8 space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-[18px] bg-white p-5 shadow-[0_2px_10px_rgba(0,0,0,0.05)]">
            <div className="font-display text-2xl sm:text-3xl font-extrabold text-[#181818] tabular-nums">
              {feePercentLabel()}
            </div>
            <div className="text-xs text-[#525252] mt-1">
              Seller fee, deducted on release
            </div>
          </div>
          <div className="rounded-[18px] bg-white p-5 shadow-[0_2px_10px_rgba(0,0,0,0.05)]">
            <div className="font-display text-2xl sm:text-3xl font-extrabold text-[#181818] tabular-nums">
              Off-chain
            </div>
            <div className="text-xs text-[#525252] mt-1">
              Balances update in the channel
            </div>
          </div>
          <div className="rounded-[18px] bg-white p-5 shadow-[0_2px_10px_rgba(0,0,0,0.05)]">
            <div className="font-display text-2xl sm:text-3xl font-extrabold text-[#181818] tabular-nums">
              0
            </div>
            <div className="text-xs text-[#525252] mt-1">
              Chargebacks or support tickets
            </div>
          </div>
          <div className="rounded-[18px] bg-white p-5 shadow-[0_2px_10px_rgba(0,0,0,0.05)]">
            <div className="font-display text-2xl sm:text-3xl font-extrabold text-[#181818] tabular-nums">
              24 hours
            </div>
            <div className="text-xs text-[#525252] mt-1">
              Automatic hold expiry &amp; return window
            </div>
          </div>
        </div>

        <div className="rounded-[20px] bg-white p-6 sm:p-8 shadow-[0_4px_16px_rgba(0,0,0,0.06)] space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-1 max-w-2xl">
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#181818]">
                How Handoff works
              </h2>
              <p className="text-sm sm:text-base text-[#525252]">
                Three deterministic steps so neither stranger has to trust first — or skip the
                hold and meter the same listing by the unit.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/matrix')}
              className="self-start sm:self-auto inline-flex items-center gap-1.5 text-sm font-bold text-[#9E3300] hover:underline"
            >
              <span className="inline-flex min-h-[24px] items-center">Inspect all 9 recovery states</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-2 border-t border-[#EAEAEA]">
            <div className="pt-4 space-y-2">
              <div className="font-condensed text-xs font-extrabold uppercase tracking-wider text-[#9E3300] tabular-nums">
                01. Lock funds
              </div>
              <h3 className="font-display text-lg font-bold text-[#181818]">
                Reserve with a hold
              </h3>
              <p className="text-sm leading-relaxed text-[#454545]">
                The buyer locks {assetLabel} in a hold invoice before leaving home. Funds are reserved in escrow—not sent to the seller.
              </p>
            </div>

            <div className="pt-4 space-y-2">
              <div className="font-condensed text-xs font-extrabold uppercase tracking-wider text-[#0B6E3D] tabular-nums">
                02. Meet and inspect
              </div>
              <h3 className="font-display text-lg font-bold text-[#181818]">
                Verify the item in person
              </h3>
              <p className="text-sm leading-relaxed text-[#454545]">
                The seller sees “Funds secured, not captured” and meets safely. The buyer checks serial numbers, seals, or condition.
              </p>
            </div>

            <div className="pt-4 space-y-2">
              <div className="font-condensed text-xs font-extrabold uppercase tracking-wider text-[#1842B6] tabular-nums">
                03. Release or cancel
              </div>
              <h3 className="font-display text-lg font-bold text-[#181818]">
                One tap settles or refunds
              </h3>
              <p className="text-sm leading-relaxed text-[#454545]">
                Happy with the item? Confirm Release—settlement is final in seconds. Walk away? Cancel returns 100% immediately.
              </p>
            </div>
          </div>

          <div className="rounded-[14px] bg-[#F4F4F4] px-4 py-3.5 text-sm leading-relaxed text-[#383838]">
            <strong className="text-[#181818]">Renting instead of buying?</strong> The same listing
            can be metered: the renter authorises units and each unit is one invoice-free Fiber
            payment, capped on the server, with no deposit and no refund step. Look for{' '}
            <strong>Meter mode</strong> on any open listing.
          </div>
        </div>
      </section>

      {/* Why Fiber Marketing Section (Asymmetric Bento Spread) */}
      <section id="section-why-fiber" className="mx-auto max-w-[1360px] px-4 sm:px-8 space-y-6">
        <div className="space-y-1 max-w-2xl">
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#181818]">
            Why Fiber works for physical meetups
          </h2>
          <p className="text-sm sm:text-base text-[#454545]">
            Protocol guarantees translated into plain human assurances.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-6 rounded-[20px] bg-white p-6 sm:p-7 shadow-[0_2px_10px_rgba(0,0,0,0.05)] flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="font-condensed text-xs font-extrabold uppercase tracking-wider text-[#0B6E3D]">
                Cryptographic hold
              </div>
              <h3 className="font-display text-xl font-bold text-[#181818]">
                Hold invoice = funds locked, not captured
              </h3>
              <p className="text-sm leading-relaxed text-[#454545]">
                A hold invoice freezes the buyer’s {assetLabel} in transit until the preimage is settled. The seller knows the buyer actually has the money before driving across town—and the buyer can still cancel cleanly if the item isn’t as described.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <VinylSticker label="Zero Prepaying Strangers" color="mint" rotateClass="-rotate-1" />
              <VinylSticker label="Instant Cancel" color="canary" rotateClass="rotate-1" />
            </div>
          </div>

          <div className="lg:col-span-3 rounded-[20px] bg-white p-6 shadow-[0_2px_10px_rgba(0,0,0,0.05)] space-y-2">
            <div className="font-condensed text-xs font-extrabold uppercase tracking-wider text-[#1842B6]">
              {assetLabel === 'CKB' ? 'Settles in CKB' : 'Stable unit'}
            </div>
            <h3 className="font-display text-lg font-bold text-[#181818]">
              {assetLabel === 'CKB'
                ? 'CKB = same unit as the network'
                : 'RUSD = stable pricing'}
            </h3>
            <p className="text-sm leading-relaxed text-[#454545]">
              {assetLabel === 'CKB'
                ? 'The price is denominated in CKB, the native asset of Nervos CKB, so the escrow never needs a bridge or a swap before it settles.'
                : 'Price hardware, cameras, or phones in RUSD without watching volatile quotes shift during your commute to the meetup spot.'}
            </p>
          </div>

          <div className="lg:col-span-3 rounded-[20px] bg-white p-6 shadow-[0_2px_10px_rgba(0,0,0,0.05)] space-y-2">
            <div className="font-condensed text-xs font-extrabold uppercase tracking-wider text-[#9E3300]">
              Micro-payments
            </div>
            <h3 className="font-display text-lg font-bold text-[#181818]">
              {feeBps / 100}% works even on $5
            </h3>
            <p className="text-sm leading-relaxed text-[#454545]">
              Channel routing costs fractions of a cent, so the flat {feeBps / 100}% seller fee holds
              on a 5 {assetLabel} escrow release. Metering pays the full price per unit with no
              invoice per tick — and no platform fee.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
