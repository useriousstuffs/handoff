import { useState } from 'react';
import { ChevronDown, Check, Clock, XCircle, Shield } from 'lucide-react';
import {
  EscrowOrder,
  StatePresentation,
  feePercentLabel,
  formatUtcDateTime,
} from '../domain/escrow';
import { CopyableField } from './CopyableField';
import { useHandoffStore } from '../state/HandoffStore';

interface ProofDrawerProps {
  order: EscrowOrder | null;
  presentation: StatePresentation;
  sellerFeeRusd: string;
  forceCopyFailure?: boolean;
  defaultOpen?: boolean;
}

export function ProofDrawer({
  order,
  presentation,
  sellerFeeRusd,
  forceCopyFailure = false,
  defaultOpen = false,
}: ProofDrawerProps) {
  const { assetLabel } = useHandoffStore();
  const [open, setOpen] = useState(defaultOpen);

  return (
    <section
      aria-label="Proof receipt"
      className="rounded-[18px] bg-white shadow-[0_2px_10px_rgba(0,0,0,0.06)] overflow-hidden"
    >
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        className="w-full min-h-[52px] flex items-center justify-between gap-4 px-5 py-3.5 text-left bg-white hover:bg-[#F7F7F7] transition-colors focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#9E3300]"
      >
        <div className="flex items-center gap-2.5">
          <Shield className="w-4 h-4 text-[#9E3300] shrink-0" aria-hidden="true" />
          <span className="font-display text-sm font-bold text-[#181818]">
            Under the hood
          </span>
          <span className="text-xs text-[#525252] hidden sm:inline">
            · Carbon-copy proof receipt
          </span>
        </div>
        <div className="flex items-center gap-3">
          <span className="font-mono text-xs text-[#525252] hidden sm:inline">
            {presentation.technicalPairLabel}
          </span>
          <ChevronDown
            className={`w-4 h-4 text-[#181818] transition-transform duration-200 ${
              open ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </div>
      </button>

      {open && (
        <div className="border-t border-[#EAEAEA] px-5 py-4 space-y-5 bg-[#F8F8F8]">
          <div className="space-y-2.5">
            <div className="font-condensed text-xs font-bold uppercase tracking-wider text-[#525252]">
              Escrow lifecycle proof
            </div>
            <ol className="space-y-2">
              {presentation.proofSteps.map((step) => (
                <li
                  key={step.label}
                  className="flex items-start justify-between gap-3 text-sm"
                >
                  <div className="flex items-center gap-2.5">
                    {step.state === 'complete' ? (
                      <Check className="w-4 h-4 text-[#0B6E3D] shrink-0" aria-hidden="true" />
                    ) : step.state === 'active' ? (
                      <Clock className="w-4 h-4 text-[#8C4500] shrink-0" aria-hidden="true" />
                    ) : step.state === 'failed' ? (
                      <XCircle className="w-4 h-4 text-[#B91C1C] shrink-0" aria-hidden="true" />
                    ) : (
                      <span
                        className="w-4 h-4 flex items-center justify-center text-[#525252]"
                        aria-hidden="true"
                      >
                        ·
                      </span>
                    )}
                    <span
                      className={
                        step.state === 'pending'
                          ? 'text-[#525252]'
                          : 'text-[#181818] font-semibold'
                      }
                    >
                      {step.label}
                    </span>
                  </div>
                  <span className="text-xs text-[#525252] text-right">
                    {step.detail}
                  </span>
                </li>
              ))}
            </ol>
          </div>

          <div className="ledger-rule pt-4 space-y-3">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs">
              <div>
                <dt className="text-[#525252]">Invoice status</dt>
                <dd className="font-mono font-semibold text-[#181818] mt-0.5">
                  {order ? order.invoiceStatus : 'None'}
                </dd>
              </div>
              <div>
                <dt className="text-[#525252]">Payment status</dt>
                <dd className="font-mono font-semibold text-[#181818] mt-0.5">
                  {order ? order.paymentStatus : 'None'}
                </dd>
              </div>
              <div>
                <dt className="text-[#525252]">Held at</dt>
                <dd className="font-mono text-[#181818] mt-0.5 tabular-nums">
                  {order?.heldAt ? formatUtcDateTime(order.heldAt) : 'Not locked yet'}
                </dd>
              </div>
              <div>
                <dt className="text-[#525252]">Seller fee ({feePercentLabel()})</dt>
                <dd className="font-mono text-[#181818] mt-0.5 tabular-nums">
                  {sellerFeeRusd} {assetLabel}
                </dd>
              </div>
            </dl>

            {order ? (
              <div className="space-y-3 pt-1">
                <CopyableField
                  label="Payment hash"
                  value={order.paymentHash}
                  accessibleName="Copy payment hash"
                  forceCopyFailure={forceCopyFailure}
                />
                <CopyableField
                  label="Fiber hold invoice"
                  value={order.invoice}
                  accessibleName="Copy Fiber hold invoice"
                  forceCopyFailure={forceCopyFailure}
                />
              </div>
            ) : (
              <p className="text-xs text-[#525252]">
                A Fiber hold invoice and payment hash are created as soon as a buyer locks funds.
              </p>
            )}

            <p className="text-xs leading-relaxed text-[#525252] pt-1">
              Testnet disclosure: The platform-hosted escrow node holds the HTLC preimage until you release or cancel. Preimages are never exposed in client UI.
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
