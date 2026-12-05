import { HandoffWordmarkSvg, VinylSticker } from './StickerArt';
import { useHandoffStore } from '../state/HandoffStore';

interface FooterProps {
  onNavigate: (path: string) => void;
}

export function Footer({ onNavigate }: FooterProps) {
  const { feeBps, holdWindowHours } = useHandoffStore();
  return (
    <footer className="bg-[#575757] text-[#F2F2F2] mt-20 pt-10 overflow-hidden">
      <div className="mx-auto max-w-[1360px] px-4 sm:px-8 space-y-10">
        {/* Top Metadata & Links Strip matching stickers.gallery drawer */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
          <div className="md:col-span-4 space-y-1">
            <div className="font-condensed text-sm font-extrabold uppercase tracking-wider text-white">
              Inspect first. Pay safe.
            </div>
            <p className="text-xs leading-relaxed text-[#E8E8E8] max-w-sm">
              Testnet demo. The escrow service holds the funds until you release them. Fiber hold invoices are modeled on testnet; the demo wallet and notifications are simulated.
            </p>
          </div>

          <nav
            aria-label="Footer navigation"
            className="md:col-span-4 flex flex-wrap md:justify-center items-center gap-x-6 gap-y-2 font-condensed text-sm font-bold uppercase tracking-wider text-[#F2F2F2]"
          >
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/');
              }}
              className="hover:text-white transition-colors py-1"
            >
              Live handoffs
            </a>
            <a
              href="/sell"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/sell');
              }}
              className="hover:text-white transition-colors py-1"
            >
              Seller desk
            </a>
            <a
              href="/matrix"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/matrix');
              }}
              className="hover:text-white transition-colors py-1"
            >
              State matrix & specs
            </a>
          </nav>

          <div className="md:col-span-4 md:text-right font-condensed text-xs font-bold uppercase tracking-wider text-[#E5E5E5]">
            {feeBps / 100}% seller fee · 0 chargebacks · {holdWindowHours}h hold window
          </div>
        </div>

        {/* Iconic Clipped Sticker Drawer Wordmark + Scattered Die-Cut Vinyl Seals */}
        <div className="relative pt-6 pb-2 select-none">
          <div className="opacity-95 translate-y-4 sm:translate-y-6 pointer-events-none">
            <HandoffWordmarkSvg variant="drawer" className="w-full h-auto" />
          </div>

          {/* Interactive Peelable Proof Stickers */}
          <div className="relative sm:absolute sm:inset-0 flex flex-wrap items-center justify-center sm:justify-between gap-2.5 sm:gap-3 px-2 pt-3 pb-6 sm:py-0">
            <VinylSticker
              label="Locked ≠ Sent"
              color="ink"
              rotateClass="-rotate-6"
              onClick={() => onNavigate('/matrix')}
            />
            <VinylSticker
              label={`${feeBps / 100}% Seller Fee`}
              color="mint"
              rotateClass="rotate-3"
              onClick={() => onNavigate('/sell')}
            />
            <VinylSticker
              label="Cancel = Refund"
              color="periwinkle"
              rotateClass="-rotate-3"
              onClick={() => onNavigate('/matrix')}
              className="hidden sm:inline-flex"
            />
            <VinylSticker
              label={`${holdWindowHours}H Hold Window`}
              color="canary"
              rotateClass="rotate-6"
              onClick={() => onNavigate('/h/h-coldcard-5')}
            />
            <VinylSticker
              label="Inspect First"
              color="orange"
              rotateClass="-rotate-2"
              onClick={() => onNavigate('/h/h-rtx-4090')}
            />
          </div>
        </div>
      </div>
    </footer>
  );
}
