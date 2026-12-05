import { useState } from 'react';
import { Check, Copy, Wallet } from 'lucide-react';
import { useHandoffStore } from '../state/HandoffStore';

interface PayoutPanelProps {
  handoffId: string;
  payoutInvoice?: string;
  payoutPaymentHash?: string;
  lastError?: string;
}

function short(value: string, head = 18, tail = 10): string {
  return value.length <= head + tail + 1 ? value : `${value.slice(0, head)}…${value.slice(-tail)}`;
}

/**
 * Seller payout. The escrow node receives the buyer's payment into its channel; payout
 * moves the seller's net out to an invoice the seller controls. The server validates the
 * invoice (currency, asset, exact net amount) before storing it and again before paying,
 * so what is shown here is what will be paid.
 */
export function PayoutPanel({
  handoffId,
  payoutInvoice,
  payoutPaymentHash,
  lastError,
}: PayoutPanelProps) {
  const { setPayoutInvoice, assetLabel } = useHandoffStore();
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await setPayoutInvoice(handoffId, draft.trim());
      setDraft('');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not save the payout invoice');
    } finally {
      setSaving(false);
    }
  };

  const copy = async () => {
    if (!payoutInvoice) return;
    try {
      await navigator.clipboard.writeText(payoutInvoice);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setError('Copy failed — select the invoice text manually.');
    }
  };

  return (
    <section className="rounded-[18px] bg-white shadow-[0_2px_10px_rgba(0,0,0,0.06)] p-5 sm:p-6 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="font-condensed text-xs font-extrabold uppercase tracking-wider text-[#1842B6]">
            Seller payout
          </div>
          <h2 className="font-display text-lg font-bold text-[#181818]">Where the money goes</h2>
          <p className="text-sm leading-relaxed text-[#454545]">
            Paste a Fiber invoice from your own node for the exact net amount. When the buyer
            releases, the escrow node settles the hold and pays this invoice in the same{' '}
            {assetLabel} channel.
          </p>
        </div>
        <Wallet className="w-5 h-5 text-[#1842B6] shrink-0" aria-hidden="true" />
      </div>

      {payoutPaymentHash ? (
        <div className="rounded-[12px] bg-[#E7F6EC] px-3.5 py-2.5 text-xs text-[#0B6E3D]">
          <div className="font-bold">Payout sent</div>
          <div className="font-mono break-all">{payoutPaymentHash}</div>
        </div>
      ) : payoutInvoice ? (
        <div className="rounded-[12px] bg-[#F4F4F4] px-3.5 py-2.5 text-xs text-[#383838] space-y-1">
          <div className="font-bold text-[#181818]">Payout invoice saved</div>
          <div className="flex items-start gap-2">
            <code className="font-mono break-all">{short(payoutInvoice)}</code>
            <button
              type="button"
              onClick={copy}
              aria-label="Copy payout invoice"
              className="shrink-0 rounded-[8px] border border-[#CCCCCC] bg-white p-1"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-[#0B6E3D]" aria-hidden="true" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-[#525252]" aria-hidden="true" />
              )}
            </button>
          </div>
          <p className="text-[#525252]">
            It will be paid at release. You can replace it below before the buyer pays.
          </p>
        </div>
      ) : (
        <div className="rounded-[12px] border border-[#E6B86A] bg-[#FFF5DF] px-3.5 py-2.5 text-xs text-[#8C4500]">
          No payout invoice yet. Without one, the payment from the buyer stays in the merchant
          node channel balance after release — it is not sent to your own wallet.
        </div>
      )}

      <div className="space-y-2">
        <label htmlFor="payout-invoice" className="block text-xs font-bold text-[#181818]">
          Payout invoice (fibt1…)
        </label>
        <textarea
          id="payout-invoice"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          rows={2}
          spellCheck={false}
          placeholder="fibt1…"
          className="w-full rounded-[12px] border border-[#CCCCCC] bg-white px-3 py-2 font-mono text-xs text-[#181818] placeholder:text-[#737373] focus:border-[#1842B6] focus-visible:outline-2 focus-visible:outline-[#1842B6]"
        />
        <button
          type="button"
          onClick={save}
          disabled={saving || draft.trim().length < 20}
          className="min-h-[40px] inline-flex items-center gap-2 rounded-[10px] bg-[#1842B6] px-3.5 py-2 text-xs font-bold text-white disabled:opacity-60"
        >
          {saving ? 'Checking with the node…' : 'Save payout invoice'}
        </button>
      </div>

      {error && (
        <p className="text-xs font-semibold text-[#B91C1C]" role="alert">
          {error}
        </p>
      )}
      {lastError && !error && (
        <p className="text-xs font-semibold text-[#8C4500]">{lastError}</p>
      )}
    </section>
  );
}
