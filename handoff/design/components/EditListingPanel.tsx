import { useEffect, useState } from 'react';
import { Pencil } from 'lucide-react';
import { useHandoffStore } from '../state/HandoffStore';

const MODE_OPTIONS: Array<{ value: 'SALE' | 'RENT' | 'BOTH'; label: string }> = [
  { value: 'SALE', label: 'Sell only' },
  { value: 'RENT', label: 'Rent only' },
  { value: 'BOTH', label: 'Sell or rent' },
];

interface EditListingPanelProps {
  handoffId: string;
  mode: 'SALE' | 'RENT' | 'BOTH';
  salePrice: string;
  rentPrice: string;
  /** Null when the listing can be edited; otherwise the reason it cannot. */
  blockedReason: string | null;
}

/**
 * Edit the mode and prices of an open listing. Title, photos and meetup are fixed on
 * purpose: a link may already be in someone's chat, so what is being sold cannot change.
 */
export function EditListingPanel({
  handoffId,
  mode,
  salePrice,
  rentPrice,
  blockedReason,
}: EditListingPanelProps) {
  const { updateListing, assetLabel } = useHandoffStore();
  const [open, setOpen] = useState(false);
  const [draftMode, setDraftMode] = useState(mode);
  const [draftSale, setDraftSale] = useState(salePrice);
  const [draftRent, setDraftRent] = useState(rentPrice);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  // Keep the form in step when the listing changes underneath it.
  useEffect(() => {
    setDraftMode(mode);
    setDraftSale(salePrice);
    setDraftRent(rentPrice);
  }, [mode, salePrice, rentPrice]);

  const sells = draftMode === 'SALE' || draftMode === 'BOTH';
  const rents = draftMode === 'RENT' || draftMode === 'BOTH';
  const changed =
    draftMode !== mode ||
    (sells && draftSale.trim() !== salePrice) ||
    (rents && draftRent.trim() !== rentPrice);

  const save = async () => {
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      await updateListing(handoffId, {
        mode: draftMode,
        ...(sells ? { salePrice: draftSale.trim() } : {}),
        ...(rents ? { rentPrice: draftRent.trim() } : {}),
      });
      setSaved(true);
      setOpen(false);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not update the listing');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      data-testid="listing-terms"
      className="rounded-[18px] bg-white shadow-[0_2px_10px_rgba(0,0,0,0.06)] p-5 sm:p-6 space-y-3"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="font-condensed text-xs font-extrabold uppercase tracking-wider text-[#525252]">
            Listing terms
          </div>
          <h2 className="font-display text-lg font-bold text-[#181818]">
            {mode === 'RENT'
              ? `Rent only Ã‚Â· ${rentPrice} ${assetLabel}/unit`
              : mode === 'SALE'
                ? `Sell only Ã‚Â· ${salePrice} ${assetLabel}`
                : `Sell ${salePrice} ${assetLabel} Ã‚Â· rent ${rentPrice} ${assetLabel}/unit`}
          </h2>
        </div>
        <Pencil className="w-4 h-4 shrink-0 text-[#525252]" aria-hidden="true" />
      </div>

      {blockedReason ? (
        <p className="text-xs text-[#8C4500]">{blockedReason}</p>
      ) : !open ? (
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => {
              setOpen(true);
              setSaved(false);
              setError(null);
            }}
            className="min-h-[40px] inline-flex items-center gap-2 rounded-[10px] border border-[#CCCCCC] bg-white px-3.5 py-2 text-xs font-bold text-[#181818] hover:bg-[#F5F5F5]"
          >
            <Pencil className="w-3 h-3" aria-hidden="true" />
            Edit price or mode
          </button>
          {saved && (
            <span className="text-xs font-semibold text-[#0B6E3D]" role="status">
              Saved
            </span>
          )}
        </div>
      ) : null}


      {open && (
        <div className="space-y-3">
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
                aria-checked={draftMode === option.value}
                onClick={() => setDraftMode(option.value)}
                className={`min-h-[40px] rounded-[10px] border px-3 py-2 font-condensed text-xs font-extrabold uppercase tracking-wider transition-colors ${
                  draftMode === option.value
                    ? 'border-[#181818] bg-[#181818] text-white'
                    : 'border-[#CCCCCC] bg-white text-[#181818] hover:bg-[#F5F5F5]'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>

          {sells && (
            <label className="block text-xs font-bold text-[#181818]">
              Sale price ({assetLabel})
              <input
                type="text"
                inputMode="decimal"
                value={draftSale}
                onChange={(event) => setDraftSale(event.target.value)}
                className="mt-1 w-full min-h-[40px] rounded-[10px] border border-[#CCCCCC] bg-white px-3 py-2 font-mono text-sm tabular-nums focus:border-[#1842B6] focus-visible:outline-2 focus-visible:outline-[#1842B6]"
              />
            </label>
          )}

          {rents && (
            <label className="block text-xs font-bold text-[#181818]">
              Rental price per unit ({assetLabel})
              <input
                type="text"
                inputMode="decimal"
                value={draftRent}
                onChange={(event) => setDraftRent(event.target.value)}
                className="mt-1 w-full min-h-[40px] rounded-[10px] border border-[#CCCCCC] bg-white px-3 py-2 font-mono text-sm tabular-nums focus:border-[#1842B6] focus-visible:outline-2 focus-visible:outline-[#1842B6]"
              />
            </label>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={save}
              disabled={saving || !changed || (sells && !draftSale.trim()) || (rents && !draftRent.trim())}
              className="min-h-[40px] inline-flex items-center gap-2 rounded-[10px] bg-[#1842B6] px-3.5 py-2 text-xs font-bold text-white disabled:opacity-60"
            >
              {saving ? 'SavingÃ¢â‚¬Â¦' : 'Save terms'}
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setError(null);
                setDraftMode(mode);
                setDraftSale(salePrice);
                setDraftRent(rentPrice);
              }}
              className="min-h-[40px] rounded-[10px] border border-[#CCCCCC] bg-white px-3.5 py-2 text-xs font-bold text-[#181818]"
            >
              Cancel
            </button>
          </div>

          <p className="text-[11px] leading-relaxed text-[#525252]">
            Changing the sale price clears any saved payout invoice, because it was created for
            the old net amount. Title, photos and meetup stay fixed.
          </p>
        </div>
      )}

      {error && (
        <p className="text-xs font-semibold text-[#B91C1C]" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}

