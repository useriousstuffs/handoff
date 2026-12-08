import { useState } from 'react';
import { ArrowRight, RotateCcw, Sliders } from 'lucide-react';
import {
  ErrorScenario,
  HandoffStatus,
  OrderStatus,
  calculateFeeBreakdown,
  feePercentLabel,
  getStatePresentation,
} from '../domain/escrow';
import { useHandoffStore } from '../state/HandoffStore';
import { EscrowProgressRail, StatusLabel, TONE_STYLES } from '../components/StatusIndicator';
import { CopyableField } from '../components/CopyableField';

interface StateMatrixPageProps {
  onNavigate: (path: string) => void;
}

type MatrixTab = 'matrix' | 'system' | 'storyboard';

interface MatrixRow {
  id: string;
  label: string;
  handoffStatus: HandoffStatus;
  orderStatus: OrderStatus | null;
  invoiceStatus: string;
  paymentStatus: string;
  errorScenario?: ErrorScenario;
  targetHandoffId: string;
}

const CORE_MATRIX_ROWS: MatrixRow[] = [
  {
    id: 'open-none',
    label: 'Open (No hold yet)',
    handoffStatus: 'OPEN',
    orderStatus: null,
    invoiceStatus: 'None',
    paymentStatus: 'None',
    targetHandoffId: 'h-coldcard-5',
  },
  {
    id: 'awaiting',
    label: 'Awaiting payment',
    handoffStatus: 'OPEN',
    orderStatus: 'AWAITING_PAYMENT',
    invoiceStatus: 'Open',
    paymentStatus: 'Created',
    targetHandoffId: 'h-coldcard-5',
  },
  {
    id: 'held',
    label: 'Funds secured (Held)',
    handoffStatus: 'RESERVED',
    orderStatus: 'HELD',
    invoiceStatus: 'Received',
    paymentStatus: 'Inflight / Success',
    targetHandoffId: 'h-rtx-4090',
  },
  {
    id: 'released',
    label: 'Released (Sold)',
    handoffStatus: 'SOLD',
    orderStatus: 'RELEASED',
    invoiceStatus: 'Paid',
    paymentStatus: 'Success',
    targetHandoffId: 'h-leica-m10r',
  },
  {
    id: 'cancelled',
    label: 'Cancelled / Refunded',
    handoffStatus: 'OPEN',
    orderStatus: 'CANCELLED',
    invoiceStatus: 'Cancelled',
    paymentStatus: 'Failed',
    targetHandoffId: 'h-edge-cancelled',
  },
  {
    id: 'expired',
    label: 'Expired hold window',
    handoffStatus: 'OPEN',
    orderStatus: 'EXPIRED',
    invoiceStatus: 'Expired',
    paymentStatus: 'Created / None',
    targetHandoffId: 'h-edge-expired',
  },
];

const EDGE_CASE_ROWS: Array<{
  id: string;
  title: string;
  scenario: ErrorScenario;
  targetHandoffId: string;
  handoffStatus: HandoffStatus;
  orderStatus: OrderStatus | null;
  behavior: string;
}> = [
  {
    id: 'rail-offline',
    title: 'Node / rail offline',
    scenario: 'RAIL_OFFLINE',
    targetHandoffId: 'h-rtx-4090',
    handoffStatus: 'RESERVED',
    orderStatus: 'HELD',
    behavior: 'Preserves last known state; offers Retry connection, Refresh status, or Create a new hold.',
  },
  {
    id: 'insufficient-liq',
    title: 'Insufficient liquidity',
    scenario: 'INSUFFICIENT_LIQUIDITY',
    targetHandoffId: 'h-coldcard-5',
    handoffStatus: 'OPEN',
    orderStatus: 'AWAITING_PAYMENT',
    behavior: 'Shows “Not enough liquidity to lock funds right now.” with Retry hold and Copy invoice.',
  },
  {
    id: 'expired-polling',
    title: 'Invoice expired while polling',
    scenario: 'EXPIRED_WHILE_POLLING',
    targetHandoffId: 'h-edge-expired',
    handoffStatus: 'OPEN',
    orderStatus: 'EXPIRED',
    behavior: 'Transitions cleanly from polling to Expired with one-tap Create a new hold.',
  },
  {
    id: 'release-failed',
    title: 'Release fails after settle',
    scenario: 'RELEASE_FAILED',
    targetHandoffId: 'h-rtx-4090',
    handoffStatus: 'RESERVED',
    orderStatus: 'HELD',
    behavior: 'Keeps funds secured; offers Retry release, Refresh status, or Cancel and refund.',
  },
  {
    id: 'cancel-fallback',
    title: 'Cancel fails after funds received',
    scenario: 'CANCEL_FALLBACK',
    targetHandoffId: 'h-rtx-4090',
    handoffStatus: 'RESERVED',
    orderStatus: 'HELD',
    behavior: 'Offers Complete fallback refund (settle + return) with zero support tickets.',
  },
  {
    id: 'payout-pending',
    title: 'Payout pending',
    scenario: 'PAYOUT_PENDING',
    targetHandoffId: 'h-rtx-4090',
    handoffStatus: 'RESERVED',
    orderStatus: 'HELD',
    behavior: 'Shows amber “Payout pending settlement” and Check settlement status (never fakes success).',
  },
  {
    id: 'copy-failed',
    title: 'Copy-to-clipboard failure',
    scenario: 'COPY_FAILED',
    targetHandoffId: 'h-coldcard-5',
    handoffStatus: 'OPEN',
    orderStatus: 'AWAITING_PAYMENT',
    behavior: 'Reveals an auto-selected read-only manual copy field on clipboard error.',
  },
  {
    id: 'dust-amount',
    title: 'Extreme micro-amount (8 decimals)',
    scenario: 'NONE',
    targetHandoffId: 'h-edge-dust',
    handoffStatus: 'RESERVED',
    orderStatus: 'HELD',
    behavior:
      'BigInt 8-decimal precision math preserves exact amount and fee rounding without NaN.',
  },
  {
    id: 'long-and-past',
    title: 'Long 600-char text & past meetup window',
    scenario: 'NONE',
    targetHandoffId: 'h-edge-long',
    handoffStatus: 'OPEN',
    orderStatus: null,
    behavior: 'Wraps cleanly at 390px and surfaces an explicit amber Past Meetup Window warning.',
  },
];

export function StateMatrixPage({ onNavigate }: StateMatrixPageProps) {
  const { demoMode, setDemoMode, applyMatrixState, resetDemoData, assetLabel } =
    useHandoffStore();
  const [activeTab, setActiveTab] = useState<MatrixTab>('matrix');
  // Ticket breakdown for a 5-unit item, computed with the deployment fee so the
  // storyboard cannot advertise 1% and 0.05 while FEE_BPS charges something else.
  const ticket = calculateFeeBreakdown('5');
  const feeLabel = feePercentLabel();

  const inspectRow = (row: {
    targetHandoffId: string;
    handoffStatus: HandoffStatus;
    orderStatus: OrderStatus | null;
    errorScenario?: ErrorScenario;
  }) => {
    applyMatrixState(row.targetHandoffId, {
      handoffStatus: row.handoffStatus,
      orderStatus: row.orderStatus,
      errorScenario: row.errorScenario ?? 'NONE',
    });
    onNavigate(`/h/${row.targetHandoffId}`);
  };

  return (
    <div className="mx-auto max-w-[1360px] px-4 sm:px-8 pt-8 pb-10 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1.5 max-w-2xl">
          <div className="font-condensed text-xs font-extrabold uppercase tracking-wider text-[#9E3300]">
            Design architecture &amp; state verification
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#181818]">
            State matrix &amp; specs
          </h1>
          <p className="text-sm sm:text-base text-[#383838]">
            Every Handoff, Order, Invoice, and Payment state mapped to exact UI, copy, recovery paths, and Tactile Die-Cut Studio Grey tokens.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setDemoMode(!demoMode)}
            className="min-h-[40px] inline-flex items-center gap-2 rounded-[12px] bg-white px-3.5 py-2 text-xs font-bold text-[#181818] shadow-xs hover:bg-[#F3F3F3]"
          >
            <Sliders className="w-3.5 h-3.5 text-[#9E3300]" aria-hidden="true" />
            <span>Demo wallet: {demoMode ? 'On' : 'Off (External only)'}</span>
          </button>
          <button
            type="button"
            onClick={resetDemoData}
            className="min-h-[40px] inline-flex items-center gap-2 rounded-[12px] bg-white px-3.5 py-2 text-xs font-semibold text-[#454545] hover:text-[#181818] shadow-xs hover:bg-[#F3F3F3]"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reset demo state</span>
          </button>
        </div>
      </div>

      <div
        role="tablist"
        aria-label="Specification sections"
        className="inline-flex flex-wrap items-center gap-1 p-1 rounded-[12px] bg-[#E5E5E5]"
      >
        {(
          [
            { key: 'matrix', label: 'State matrix & edge cases' },
            { key: 'system', label: 'Foundations & components' },
            { key: 'storyboard', label: '3-minute demo storyboard' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`min-h-[38px] px-3.5 rounded-[9px] font-condensed text-xs font-extrabold uppercase tracking-wider transition-colors whitespace-nowrap ${
              activeTab === tab.key
                ? 'bg-white text-[#181818] shadow-xs'
                : 'text-[#525252] hover:text-[#181818]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'matrix' && (
        <div className="space-y-10">
          <section className="space-y-4">
            <h2 className="font-display text-lg font-bold text-[#181818]">
              Core escrow state matrix
            </h2>
            <div
              className="rounded-[20px] bg-white shadow-[0_6px_20px_rgba(0,0,0,0.06)] overflow-x-auto focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9E3300]"
              role="region"
              aria-label="Core escrow state matrix, scrolls horizontally on narrow screens"
              tabIndex={0}
            >
              <table className="w-full text-left border-collapse min-w-[820px]">
                <thead>
                  <tr className="border-b border-[#EAEAEA] bg-[#F8F8F8] font-condensed text-xs font-extrabold uppercase tracking-wider text-[#525252]">
                    <th className="py-3.5 px-4">State</th>
                    <th className="py-3.5 px-4">Handoff / Order</th>
                    <th className="py-3.5 px-4">Buyer primary CTA</th>
                    <th className="py-3.5 px-4">What seller sees</th>
                    <th className="py-3.5 px-4">Proof pair</th>
                    <th className="py-3.5 px-4 text-right">Inspect</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFEFEF] text-xs">
                  {CORE_MATRIX_ROWS.map((row) => {
                    const fakeOrder = row.orderStatus
                      ? {
                          id: 'ord_preview',
                          handoffId: row.targetHandoffId,
                          status: row.orderStatus,
                          invoiceStatus: 'Open' as const,
                          paymentStatus: 'Created' as const,
                          invoice: 'fibt1...',
                          paymentHash: '0x...',
                          amountRusd: '5',
                          sellerFeeRusd: '0.05',
                          netToSellerRusd: '4.95',
                          createdAt: '',
                          expiresAt: '',
                          heldAt: null,
                          settledAt: null,
                          cancelledAt: null,
                        }
                      : null;
                    const pres = getStatePresentation(
                      row.handoffStatus,
                      fakeOrder,
                      '5',
                      'NONE',
                      demoMode
                    );
                    return (
                      <tr key={row.id} className="hover:bg-[#FAFAFA]">
                        <td className="py-3.5 px-4 align-top">
                          <StatusLabel tone={pres.tone} label={row.label} />
                        </td>
                        <td className="py-3.5 px-4 align-top font-mono text-[#181818]">
                          <div className="font-bold">{row.handoffStatus}</div>
                          <div className="text-[#525252]">
                            {row.orderStatus ?? 'NO_ORDER'}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 align-top font-semibold text-[#181818]">
                          {pres.primaryActionLabel ?? 'None (Terminal)'}
                        </td>
                        <td className="py-3.5 px-4 align-top text-[#454545] max-w-[240px]">
                          {pres.sellerSummary}
                        </td>
                        <td className="py-3.5 px-4 align-top font-mono text-[#525252]">
                          <div>Inv: {row.invoiceStatus}</div>
                          <div>Pay: {row.paymentStatus}</div>
                        </td>
                        <td className="py-3.5 px-4 align-top text-right">
                          <button
                            type="button"
                            onClick={() => inspectRow(row)}
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-[10px] bg-[#F3F3F3] px-3 py-1.5 text-xs font-bold text-[#181818] hover:bg-[#E5E5E5] whitespace-nowrap"
                          >
                            <span>Open live</span>
                            <ArrowRight className="w-3.5 h-3.5 text-[#9E3300]" aria-hidden="true" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <section className="space-y-4">
            <h2 className="font-display text-lg font-bold text-[#181818]">
              Edge cases &amp; recovery paths (zero dead ends)
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {EDGE_CASE_ROWS.map((edge) => (
                <div
                  key={edge.id}
                  className="rounded-[18px] bg-white p-5 shadow-[0_2px_10px_rgba(0,0,0,0.05)] flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <h3 className="font-display text-sm font-bold text-[#181818]">
                      {edge.title}
                    </h3>
                    <p className="text-xs leading-relaxed text-[#525252]">
                      {edge.behavior}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      inspectRow({
                        targetHandoffId: edge.targetHandoffId,
                        handoffStatus: edge.handoffStatus,
                        orderStatus: edge.orderStatus,
                        errorScenario: edge.scenario,
                      })
                    }
                    className="min-h-[40px] w-full inline-flex items-center justify-center gap-1.5 rounded-[12px] bg-[#F3F3F3] px-3 py-2 text-xs font-bold text-[#181818] hover:bg-[#E6E6E6]"
                  >
                    <span>Simulate in checkout</span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#9E3300]" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {activeTab === 'system' && (
        <div className="space-y-10">
          <section className="rounded-[20px] bg-white p-6 shadow-[0_2px_10px_rgba(0,0,0,0.05)] space-y-3">
            <h2 className="font-display text-lg font-bold text-[#181818]">
              Design thesis: Tactile Die-Cut Studio Grey &amp; Vinyl Seals
            </h2>
            <p className="text-sm leading-relaxed text-[#454545] max-w-3xl">
              Inspired by physical vinyl sticker sheets and gallery catalogs, Handoff pairs a flat matte Studio Grey canvas (#D4D4D4) with monumental white-bordered die-cut typography, rounded square gallery tiles (#FFFFFF) with condensed borderless captions, Signal Orange (#B23C00) die-cut action triggers, and a #575757 Sticker Drawer footer.
            </p>
          </section>

          <section className="space-y-4">
            <h2 className="font-display text-lg font-bold text-[#181818]">
              Color &amp; semantic tokens
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
              {[
                { name: 'Studio Grey', hex: '#D4D4D4' },
                { name: 'Drawer Slate', hex: '#575757' },
                { name: 'Vinyl Card', hex: '#FFFFFF' },
                { name: 'Charcoal Ink', hex: '#181818' },
                { name: 'Signal Orange', hex: '#B23C00' },
                { name: 'Acid Mint', hex: '#38E577' },
                { name: 'Canary Vinyl', hex: '#FFD60A' },
              ].map((tok) => (
                <div
                  key={tok.name}
                  className="rounded-[16px] bg-white shadow-[0_2px_10px_rgba(0,0,0,0.05)] overflow-hidden"
                >
                  <div
                    className="h-14 w-full border-b border-[#EFEFEF]"
                    style={{ backgroundColor: tok.hex }}
                  />
                  <div className="p-3 space-y-0.5">
                    <div className="text-xs font-bold text-[#181818]">
                      {tok.name}
                    </div>
                    <div className="font-mono text-xs text-[#525252]">
                      {tok.hex}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="space-y-4">
            <h2 className="font-display text-lg font-bold text-[#181818]">
              Component inventory
            </h2>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="rounded-[20px] bg-white p-5 shadow-[0_2px_10px_rgba(0,0,0,0.05)] space-y-4">
                <div className="font-condensed text-xs font-bold uppercase tracking-wider text-[#525252]">
                  Semantic state panels (icon + explicit copy)
                </div>
                <div className="space-y-2.5">
                  {(
                    [
                      { tone: 'amber', label: `Awaiting 5 ${assetLabel} lock` },
                      { tone: 'mint', label: 'Funds secured in escrow.' },
                      { tone: 'blue', label: 'Released to seller.' },
                      { tone: 'neutral', label: 'Refunded.' },
                      { tone: 'red', label: 'Hold window expired.' },
                    ] as const
                  ).map((item) => (
                    <div
                      key={item.label}
                      className={`rounded-[12px] border px-3.5 py-2.5 ${TONE_STYLES[item.tone].surface} ${TONE_STYLES[item.tone].border}`}
                    >
                      <StatusLabel tone={item.tone} label={item.label} />
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-[20px] bg-white p-5 shadow-[0_2px_10px_rgba(0,0,0,0.05)] space-y-5">
                <div className="font-condensed text-xs font-bold uppercase tracking-wider text-[#525252]">
                  Escrow progress rail &amp; copyable hash field
                </div>
                <EscrowProgressRail step={2} tone="mint" />
                <CopyableField
                  label="Sample hold invoice"
                  value={`fibt1${assetLabel.toLowerCase()}5q94a8f10b9e2c7d881920a3fhold`}
                  accessibleName="Copy sample hold invoice"
                />
              </div>
            </div>
          </section>
        </div>
      )}

      {activeTab === 'storyboard' && (
        <section className="space-y-4">
          <h2 className="font-display text-lg font-bold text-[#181818]">
            3-minute screen-recorded demo storyboard (390px &amp; 1440px)
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[
              {
                time: '0:00 – 0:25',
                viewport: '1440px Marketing Landing (/)',
                action: 'Show HANDOFF die-cut wordmark, interactive Locked ≠ Sent preview, and square vinyl gallery tiles.',
                proof: 'Viewer grasps “Locked ≠ Sent” and Testnet disclosure within 5 seconds.',
              },
              {
                time: '0:25 – 1:05',
                viewport: '390px Seller Desk (/sell)',
                action: `Create a 5 ${assetLabel} item with live ticket preview; verify ${feeLabel} fee (${ticket.feeFormatted} ${assetLabel}) & ${ticket.netFormatted} ${assetLabel} net.`,
                proof: 'Seller link created under 60s; tap Copy link & Preview as buyer.',
              },
              {
                time: '1:05 – 1:55',
                viewport: '390px Buyer Checkout (/h/:id)',
                action: `Tap Lock 5 ${assetLabel} -> Pay with demo wallet -> Funds secured. Show Table Pass & Seller view.`,
                proof: 'Seller sees “Funds secured, not captured”; open Under the hood proof receipt.',
              },
              {
                time: '1:55 – 2:30',
                viewport: '390px Final Release (/h/:id)',
                action: `Check off inspection checklist -> tap Release 5 ${assetLabel} -> confirm finality dialog.`,
                proof: 'Transitions to Blue SOLD / Paid / Success state with final receipt.',
              },
              {
                time: '2:30 – 3:00',
                viewport: '1440px State Matrix (/matrix)',
                action: 'Trigger Cancel & refund -> re-lock, plus Node Offline recovery without dead ends.',
                proof: 'Every error state offers Retry, Refresh, or Create a new hold.',
              },
            ].map((beat) => (
              <div
                key={beat.time}
                className="rounded-[18px] bg-white p-5 shadow-[0_2px_10px_rgba(0,0,0,0.05)] space-y-2"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono font-bold text-[#9E3300] tabular-nums">
                    {beat.time}
                  </span>
                  <span className="font-mono text-[#525252]">{beat.viewport}</span>
                </div>
                <div className="text-sm font-bold text-[#181818]">
                  {beat.action}
                </div>
                <p className="text-xs text-[#525252]">{beat.proof}</p>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
