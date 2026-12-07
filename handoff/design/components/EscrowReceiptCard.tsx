import { useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckSquare,
  Eye,
  Lock,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Square,
  Wallet,
} from 'lucide-react';
import {
  ErrorScenario,
  HandoffItem,
  calculateFeeBreakdown,
  formatUtcDateTime,
  getShortVerificationCode,
  getStatePresentation,
  isMeetupInPast,
} from '../domain/escrow';
import { useHandoffStore } from '../state/HandoffStore';
import { CopyableField } from './CopyableField';
import { EscrowProgressRail, StatusLabel, TONE_STYLES } from './StatusIndicator';

interface EscrowReceiptCardProps {
  handoff: HandoffItem;
  viewRole: 'buyer' | 'seller';
  onChangeRole: (role: 'buyer' | 'seller') => void;
}

const INSPECTION_ITEMS = [
  'Physical condition & seals match listing',
  'Functional or serial check passed in person',
];

export function EscrowReceiptCard({
  handoff,
  viewRole,
  onChangeRole,
}: EscrowReceiptCardProps) {
  const {
    demoMode,
    assetLabel,
    feeBps,
    holdWindowHours,
    demoWalletBalanceRusd,
    isBusyId,
    busyActionLabel,
    lockFunds,
    payWithDemoWallet,
    releaseFunds,
    cancelAndRefund,
    createNewHold,
    refreshStatus,
    setScenario,
  } = useHandoffStore();

  const [confirmingRelease, setConfirmingRelease] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);
  const [showTablePass, setShowTablePass] = useState(false);
  const [checkedItems, setCheckedItems] = useState<boolean[]>([false, false]);

  const breakdown = calculateFeeBreakdown(handoff.priceRusd);
  const errorScenario: ErrorScenario = handoff.order?.errorScenario ?? 'NONE';
  const presentation = getStatePresentation(
    handoff.status,
    handoff.order,
    breakdown.amountFormatted,
    errorScenario,
    demoMode
  );

  const toneStyles = TONE_STYLES[presentation.tone];
  const isBusy = isBusyId === handoff.id;
  const pastMeetup = isMeetupInPast(handoff.meetupEndsAt);
  const forceCopyFail = errorScenario === 'COPY_FAILED';
  const tableCode = getShortVerificationCode(handoff.id, handoff.order?.id);

  const toggleCheck = (index: number) => {
    setCheckedItems((prev) => prev.map((v, i) => (i === index ? !v : v)));
  };

  const handlePrimaryAction = async () => {
    if (isBusy) return;

    if (
      errorScenario === 'RAIL_OFFLINE' ||
      errorScenario === 'SERVICE_OFFLINE' ||
      errorScenario === 'LISTING_UNAVAILABLE' ||
      errorScenario === 'PAYOUT_PENDING'
    ) {
      await refreshStatus(handoff.id);
      return;
    }
    if (errorScenario === 'INSUFFICIENT_LIQUIDITY') {
      await payWithDemoWallet(handoff.id);
      return;
    }
    if (errorScenario === 'RELEASE_FAILED') {
      await releaseFunds(handoff.id);
      return;
    }
    if (errorScenario === 'CANCEL_FALLBACK') {
      await cancelAndRefund(handoff.id);
      return;
    }
    if (errorScenario === 'EXPIRED_WHILE_POLLING') {
      await createNewHold(handoff.id);
      return;
    }

    if (!handoff.order) {
      await lockFunds(handoff.id);
      return;
    }

    switch (handoff.order.status) {
      case 'AWAITING_PAYMENT':
        if (demoMode) {
          await payWithDemoWallet(handoff.id);
        } else {
          setShowQrModal(true);
        }
        break;
      case 'HELD':
        setConfirmingRelease(true);
        break;
      case 'CANCELLED':
      case 'EXPIRED':
        await createNewHold(handoff.id);
        break;
      case 'RELEASED':
        break;
    }
  };

  const handleSecondaryAction = async () => {
    if (isBusy) return;
    if (
      errorScenario === 'RAIL_OFFLINE' ||
      errorScenario === 'RELEASE_FAILED' ||
      errorScenario === 'CANCEL_FALLBACK'
    ) {
      await refreshStatus(handoff.id);
      return;
    }
    if (errorScenario === 'INSUFFICIENT_LIQUIDITY') {
      setShowQrModal(true);
      return;
    }
    if (
      handoff.order?.status === 'AWAITING_PAYMENT' ||
      handoff.order?.status === 'HELD'
    ) {
      setConfirmingRelease(false);
      await cancelAndRefund(handoff.id);
    }
  };

  const handleConfirmRelease = async () => {
    setConfirmingRelease(false);
    await releaseFunds(handoff.id);
  };

  return (
    <div
      className="rounded-[20px] bg-white shadow-[0_8px_24px_rgba(0,0,0,0.08)] overflow-visible"
      data-testid="escrow-receipt-card"
    >
      {/* Top perspective header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EAEAEA] px-5 py-3.5 bg-[#F8F8F8] rounded-t-[20px]">
        <div className="flex items-center gap-2 text-xs font-mono font-medium text-[#525252]">
          <span className="font-bold text-[#181818]">#{tableCode}</span>
          <span aria-hidden="true">·</span>
          <span>
            {demoMode
              ? 'Testnet · Demo wallet'
              : 'Testnet · External wallet'}
          </span>
        </div>

        <div
          role="group"
          aria-label="Perspective view"
          className="inline-flex items-center rounded-[10px] bg-[#E5E5E5] p-1"
        >
          <button
            type="button"
            onClick={() => onChangeRole('buyer')}
            aria-pressed={viewRole === 'buyer'}
            className={`min-h-[28px] px-2.5 rounded-[7px] text-xs font-semibold transition-colors whitespace-nowrap ${
              viewRole === 'buyer'
                ? 'bg-white text-[#181818] shadow-xs'
                : 'text-[#525252] hover:text-[#181818]'
            }`}
          >
            Buyer copy
          </button>
          <button
            type="button"
            onClick={() => onChangeRole('seller')}
            aria-pressed={viewRole === 'seller'}
            className={`min-h-[28px] px-2.5 rounded-[7px] text-xs font-semibold transition-colors whitespace-nowrap ${
              viewRole === 'seller'
                ? 'bg-white text-[#181818] shadow-xs'
                : 'text-[#525252] hover:text-[#181818]'
            }`}
          >
            Seller copy
          </button>
        </div>
      </div>

      {/* Upper Ticket Section */}
      <div className="p-5 space-y-5">
        <div aria-live="polite" className="sr-only">
          {presentation.orderHeadline}{' '}
          {viewRole === 'buyer' ? presentation.buyerSummary : presentation.sellerSummary}
        </div>

        {/* High-contrast State Panel */}
        <div
          className={`rounded-[14px] border px-4 py-3.5 space-y-1.5 ${toneStyles.surface} ${toneStyles.border}`}
        >
          <div className="flex items-center justify-between gap-2">
            <StatusLabel
              tone={presentation.tone}
              label={presentation.orderHeadline}
              isLive={isBusy}
            />
            {handoff.order?.status === 'HELD' && errorScenario === 'NONE' && (
              <button
                type="button"
                onClick={() => setShowTablePass((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-bold text-[#0B6E3D] underline underline-offset-4 hover:opacity-80 shrink-0"
              >
                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{showTablePass ? 'Hide pass' : 'Table pass'}</span>
              </button>
            )}
          </div>
          <p className="text-sm leading-relaxed text-[#181818]">
            {viewRole === 'buyer'
              ? presentation.buyerSummary
              : presentation.sellerSummary}
          </p>
        </div>

        {/* Full-bleed Mint Vault Pass when Table Pass toggled */}
        {showTablePass && handoff.order?.status === 'HELD' && (
          <div className="rounded-[14px] bg-[#0B7A43] text-white p-4 space-y-2 shadow-sm">
            <div className="flex items-center justify-between font-condensed text-xs font-bold uppercase tracking-wider text-[#D1FAE5]">
              <span>SHOW TO SELLER AT MEETUP</span>
              <span>Ticket #{tableCode}</span>
            </div>
            <div className="font-display text-2xl font-extrabold tabular-nums">
              {breakdown.amountFormatted} {assetLabel} SECURED
            </div>
            <div className="text-xs text-[#E6F8EE]">
              Held on Fiber testnet escrow. Not yet released. Buyer inspects item first.
            </div>
          </div>
        )}

        {pastMeetup && handoff.status !== 'SOLD' && handoff.status !== 'CANCELLED' && (
          <div className="flex items-start gap-2.5 rounded-[12px] border border-[#E6B86A] bg-[#FFF5DF] px-3.5 py-2.5 text-xs text-[#8C4500]">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              Meetup window ended ({formatUtcDateTime(handoff.meetupEndsAt)}). Confirm a new time with the seller before locking funds.
            </span>
          </div>
        )}

        {handoff.order?.buyerAddress && (
          <div className="flex items-center justify-between gap-3 rounded-[12px] bg-[#F0F0F0] px-3.5 py-2.5 text-xs">
            <span className="font-condensed font-bold uppercase tracking-wider text-[#525252]">
              Buyer wallet
            </span>
            <span className="font-mono text-[11px] font-bold text-[#181818] break-all text-right">
              {handoff.order.buyerAddress}
            </span>
          </div>
        )}

        {/* Escrow Amount Ledger */}
        <div className="space-y-3">
          <div className="flex items-baseline justify-between gap-4">
            <span className="font-condensed text-xs font-bold uppercase tracking-wider text-[#525252]">
              Escrow sum
            </span>
            <div className="text-right">
              <span className="font-display text-3xl font-extrabold tracking-tight text-[#181818] tabular-nums">
                {breakdown.amountFormatted}
              </span>{' '}
              <span className="font-mono text-sm font-bold text-[#525252]">
                {assetLabel}
              </span>
            </div>
          </div>

          <div className="ledger-rule pt-3 space-y-1.5 text-xs">
            <div className="flex items-center justify-between text-[#525252]">
              <span>{feeBps / 100}% seller fee (paid on release)</span>
              <span className="font-mono tabular-nums">
                {breakdown.feeFormatted} {assetLabel}
              </span>
            </div>
            <div className="flex items-center justify-between text-[#181818] font-bold">
              <span>Seller receives on release</span>
              <span className="font-mono tabular-nums">
                {breakdown.netFormatted} {assetLabel}
              </span>
            </div>
          </div>
        </div>

        {/* 3-Step Escrow Rail */}
        <EscrowProgressRail step={presentation.progressStep} tone={presentation.tone} />
      </div>

      {/* Physical Perforated Action Stub */}
      <div className="waybill-perforation px-5 py-5 bg-[#F4F4F4] rounded-b-[20px] space-y-4">
        {handoff.order?.status === 'AWAITING_PAYMENT' &&
          errorScenario !== 'EXPIRED_WHILE_POLLING' && (
            <div className="space-y-3">
              <CopyableField
                label={`Hold invoice (${holdWindowHours}h lock)`}
                value={handoff.order.invoice}
                accessibleName="Copy hold invoice"
                forceCopyFailure={forceCopyFail}
              />

              <div className="flex items-center justify-between gap-2 text-xs text-[#525252]">
                {demoMode ? (
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#181818]">
                    <Wallet className="w-3.5 h-3.5 text-[#9E3300]" aria-hidden="true" />
                    <span>Demo wallet: {demoWalletBalanceRusd} {assetLabel}</span>
                  </span>
                ) : (
                  <span>Simulated demo wallet is off</span>
                )}
                <button
                  type="button"
                  onClick={() => setShowQrModal((v) => !v)}
                  className="inline-flex items-center gap-1 font-bold text-[#181818] underline underline-offset-4 hover:text-[#9E3300] py-1 px-1.5 rounded focus-visible:outline-2 focus-visible:outline-[#9E3300]"
                >
                  <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{showQrModal ? 'Hide QR' : 'Wallet QR'}</span>
                </button>
              </div>

              {showQrModal && (
                <div className="rounded-[14px] border border-[#DEDEDE] bg-white p-4 flex items-center gap-4">
                  <div
                    className="w-20 h-20 rounded-[8px] border border-[#DEDEDE] bg-white p-1.5 shrink-0 grid grid-cols-5 grid-rows-5 gap-0.5"
                    aria-label="Hold invoice QR code"
                  >
                    {Array.from({ length: 25 }).map((_, idx) => {
                      const on =
                        idx < 5 ||
                        idx % 5 === 0 ||
                        idx === 12 ||
                        idx === 18 ||
                        idx === 8 ||
                        idx === 14 ||
                        idx > 20;
                      return (
                        <div
                          key={idx}
                          className={on ? 'bg-[#181818]' : 'bg-white'}
                        />
                      );
                    })}
                  </div>
                  <div className="space-y-1.5 min-w-0">
                    <div className="text-xs font-bold text-[#181818]">
                      Scan or open in Fiber wallet
                    </div>
                    <p className="text-xs text-[#525252]">
                      Real Fiber wallet URIs launch here. In this testnet demo, use the demo wallet button below.
                    </p>
                    <a
                      href={`fiber:${handoff.order.invoice}`}
                      onClick={(e) => {
                        e.preventDefault();
                        setShowQrModal(false);
                      }}
                      className="inline-flex items-center gap-1 text-xs font-bold text-[#9E3300] hover:underline"
                    >
                      <span>Open fiber: link</span>
                      <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </a>
                  </div>
                </div>
              )}
            </div>
          )}

        {viewRole === 'buyer' &&
          handoff.order?.status === 'HELD' &&
          errorScenario === 'NONE' &&
          !confirmingRelease && (
            <div className="rounded-[14px] bg-white border border-[#E5E5E5] p-3.5 space-y-2">
              <div className="font-condensed text-xs font-bold uppercase tracking-wider text-[#181818]">
                Inspection sign-off
              </div>
              <div className="space-y-1.5">
                {INSPECTION_ITEMS.map((item, idx) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => toggleCheck(idx)}
                    aria-pressed={checkedItems[idx]}
                    className="w-full min-h-[36px] flex items-center gap-2.5 text-left text-xs text-[#181818] hover:text-[#0B6E3D] rounded py-1"
                  >
                    {checkedItems[idx] ? (
                      <CheckSquare className="w-4 h-4 text-[#0B6E3D] shrink-0" aria-hidden="true" />
                    ) : (
                      <Square className="w-4 h-4 text-[#525252] shrink-0" aria-hidden="true" />
                    )}
                    <span className={checkedItems[idx] ? 'line-through text-[#525252]' : ''}>
                      {item}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

        {viewRole === 'seller' ? (
          <div className="space-y-2.5">
            <div className="rounded-[14px] bg-white border border-[#E5E5E5] px-4 py-3 text-xs leading-relaxed text-[#525252]">
              {handoff.order?.status === 'HELD' ? (
                <span className="flex items-start gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#0B6E3D] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    <strong className="text-[#181818]">Seller guidance:</strong> Funds are secured in escrow, not captured yet. Hand over the item only after the buyer inspects it and confirms Release.
                  </span>
                </span>
              ) : handoff.order?.status === 'RELEASED' ? (
                <span>
                  Settlement complete. {breakdown.netFormatted} {assetLabel} was released to the seller.
                </span>
              ) : (
                <span>
                  Seller copy is read-only. Switch to Buyer copy to test locking, cancelling, or releasing the hold.
                </span>
              )}
            </div>
            {(errorScenario !== 'NONE' || handoff.order?.status === 'AWAITING_PAYMENT') && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => refreshStatus(handoff.id)}
                className="min-h-[44px] w-full inline-flex items-center justify-center gap-2 rounded-[12px] border border-[#D4D4D4] bg-white px-4 py-2.5 text-sm font-semibold text-[#181818] hover:bg-[#EAEAEA] disabled:opacity-50 transition-colors"
              >
                <RefreshCw
                  className={`w-4 h-4 ${isBusy ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>{isBusy ? busyActionLabel : 'Refresh escrow status'}</span>
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-2.5">
            {confirmingRelease ? (
              <div
                className="rounded-[14px] border border-[#E6B86A] bg-[#FFF5DF] p-4 space-y-3"
                role="alertdialog"
                aria-label="Confirm final release"
              >
                <div className="space-y-1">
                  <div className="text-sm font-bold text-[#181818]">
                    Confirm final release of {breakdown.amountFormatted} {assetLabel}
                  </div>
                  <p className="text-xs leading-relaxed text-[#454545]">
                    Release is final and sends {breakdown.netFormatted} {assetLabel} to the seller immediately. Only confirm after inspecting the item.
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={handleConfirmRelease}
                    className="min-h-[44px] flex-1 inline-flex items-center justify-center gap-2 rounded-[12px] bg-[#B23C00] px-4 py-2.5 text-sm font-bold text-white sticker-cutout-sm hover:bg-[#9A3300] active:scale-[0.98] transition-all disabled:opacity-60"
                  >
                    <Lock className="w-4 h-4" aria-hidden="true" />
                    <span>Yes, release funds now</span>
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => setConfirmingRelease(false)}
                    className="min-h-[44px] px-4 py-2.5 rounded-[12px] border border-[#CCCCCC] bg-white text-sm font-semibold text-[#181818] hover:bg-[#EAEAEA] transition-colors"
                  >
                    Go back
                  </button>
                </div>
              </div>
            ) : (
              <>
                {presentation.primaryActionLabel && (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={handlePrimaryAction}
                    className="min-h-[48px] w-full inline-flex items-center justify-center gap-2 rounded-[14px] bg-[#B23C00] px-5 py-3 text-sm font-bold text-white sticker-cutout-sm hover:bg-[#9A3300] active:scale-[0.98] transition-all disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#181818]"
                  >
                    {isBusy ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" />
                        <span>{busyActionLabel || 'Checking…'}</span>
                      </>
                    ) : (
                      <span>{presentation.primaryActionLabel}</span>
                    )}
                  </button>
                )}

                {presentation.secondaryActionLabel && (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={handleSecondaryAction}
                    className={`min-h-[44px] w-full inline-flex items-center justify-center rounded-[12px] border border-[#D4D4D4] px-4 py-2.5 text-sm font-semibold transition-colors disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[#9E3300] ${
                      handoff.order?.status === 'HELD' && errorScenario === 'NONE'
                        ? 'bg-white text-[#181818] hover:bg-[#FDECEC] hover:text-[#B91C1C]'
                        : 'bg-white text-[#181818] hover:bg-[#EAEAEA]'
                    }`}
                  >
                    {presentation.secondaryActionLabel}
                  </button>
                )}

                {presentation.recoveryActionLabel && (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => {
                      setScenario(handoff.id, 'NONE');
                      createNewHold(handoff.id);
                    }}
                    className="min-h-[44px] w-full inline-flex items-center justify-center rounded-[12px] bg-transparent px-4 py-2 text-xs font-semibold text-[#525252] hover:text-[#181818] transition-colors"
                  >
                    {presentation.recoveryActionLabel}
                  </button>
                )}
              </>
            )}

            <p className="text-xs leading-relaxed text-[#525252] text-center pt-1">
              {presentation.safetyNote}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
