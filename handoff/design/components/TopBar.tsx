import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { SealMark } from './SealMark';
import { WalletButton } from './WalletButton';

interface TopBarProps {
  currentPath: string;
  onNavigate: (path: string) => void;
}

export function TopBar({ currentPath, onNavigate }: TopBarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Sections render after client-side navigation, so retry until the target
  // exists instead of scrolling once into the void.
  const scrollToSection = (sectionId: string, attempt = 0) => {
    const target = document.getElementById(sectionId);
    if (target) {
      // Offset for the sticky header so the heading is not hidden under it.
      const top = target.getBoundingClientRect().top + window.scrollY - 88;
      window.scrollTo({ top: top > 0 ? top : 0, behavior: 'smooth' });
      return;
    }
    if (attempt < 20) {
      window.setTimeout(() => scrollToSection(sectionId, attempt + 1), 50);
    }
  };

  const handleLink = (path: string) => {
    setMobileMenuOpen(false);
    if (path.startsWith('#section-')) {
      // The DOM id already includes the "section-" prefix, so only strip "#".
      const sectionId = path.slice(1);
      // Closing the mobile menu reflows the page, so scroll after the next paint.
      const scrollAfterPaint = () =>
        window.requestAnimationFrame(() =>
          window.requestAnimationFrame(() => scrollToSection(sectionId)),
        );
      if (currentPath !== '/') {
        onNavigate('/');
        window.setTimeout(scrollAfterPaint, 60);
      } else {
        scrollAfterPaint();
      }
      return;
    }
    onNavigate(path);
  };

  return (
    <header className="sticky top-0 z-40 bg-[#D4D4D4]/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1360px] items-center justify-between gap-8 px-4 sm:px-8">
        {/* Zone 1: Single wordmark element */}
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            handleLink('/');
          }}
          className="flex items-center gap-2.5 font-display text-[20px] font-extrabold tracking-[-0.03em] text-[#181818] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#9E3300] rounded"
        >
          <SealMark className="w-7 h-7 shrink-0 drop-shadow-xs" state="locked" />
          <span>Handoff</span>
        </a>

        {/* Zone 2: concise single-line navigation links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-4 lg:gap-7 font-sans text-[13px] lg:text-[14px] font-semibold tracking-[0.005em] text-[#3F3F3F]"
        >
          <a
            href="#section-how-it-works"
            onClick={(e) => {
              e.preventDefault();
              handleLink('#section-how-it-works');
            }}
            className="hover:text-[#181818] transition-colors whitespace-nowrap shrink-0 py-1 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#9E3300] rounded"
          >
            How it works
          </a>
          <a
            href="#section-why-fiber"
            onClick={(e) => {
              e.preventDefault();
              handleLink('#section-why-fiber');
            }}
            className="hover:text-[#181818] transition-colors whitespace-nowrap shrink-0 py-1 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#9E3300] rounded"
          >
            Why Fiber
          </a>
          <a
            href="/rent"
            onClick={(e) => {
              e.preventDefault();
              handleLink('/rent');
            }}
            className={`transition-colors whitespace-nowrap shrink-0 py-1 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#9E3300] rounded ${
              currentPath === '/rent'
                ? 'text-[#181818] underline underline-offset-8 decoration-2 decoration-[#E04E00]'
                : 'hover:text-[#181818]'
            }`}
          >
            Rent it
          </a>
          <a
            href="/sell"
            onClick={(e) => {
              e.preventDefault();
              handleLink('/sell');
            }}
            className={`transition-colors whitespace-nowrap shrink-0 py-1 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#9E3300] rounded ${
              currentPath === '/sell'
                ? 'text-[#181818] underline underline-offset-8 decoration-2 decoration-[#E04E00]'
                : 'hover:text-[#181818]'
            }`}
          >
            Seller desk
          </a>
          <a
            href="/matrix"
            onClick={(e) => {
              e.preventDefault();
              handleLink('/matrix');
            }}
            className={`transition-colors whitespace-nowrap shrink-0 py-1 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#9E3300] rounded ${
              currentPath === '/matrix'
                ? 'text-[#181818] underline underline-offset-8 decoration-2 decoration-[#E04E00]'
                : 'hover:text-[#181818]'
            }`}
          >
            State matrix
          </a>
        </nav>

        {/* Zone 3: wallet identity + 1 signature die-cut orange sticker primary action */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden sm:block">
            <WalletButton />
          </div>
          <button
            type="button"
            onClick={() => handleLink('/sell')}
            className="hidden sm:inline-flex min-h-[38px] items-center justify-center rounded-[12px] bg-[#B23C00] px-4 py-1.5 font-display text-[13.5px] font-bold tracking-[0.015em] text-white sticker-cutout-sm -rotate-2 hover:rotate-0 hover:bg-[#9A3300] active:scale-95 transition-all whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#181818]"
          >
            Create handoff
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            className="inline-flex md:hidden min-h-[44px] min-w-[44px] items-center justify-center rounded-[12px] bg-white text-[#181818] shadow-xs hover:bg-[#F3F3F3] focus-visible:outline-2 focus-visible:outline-[#9E3300]"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <div className="md:hidden border-t border-[#C0C0C0] bg-[#E5E5E5] px-4 py-3">
          <nav aria-label="Mobile navigation" className="flex flex-col gap-1">
            <a
              href="#section-how-it-works"
              onClick={(e) => {
                e.preventDefault();
                handleLink('#section-how-it-works');
              }}
              className="min-h-[44px] flex items-center px-3 rounded-[10px] font-sans text-[15px] font-semibold tracking-normal text-[#333333] hover:text-[#181818] hover:bg-white"
            >
              How it works
            </a>
            <a
              href="#section-why-fiber"
              onClick={(e) => {
                e.preventDefault();
                handleLink('#section-why-fiber');
              }}
              className="min-h-[44px] flex items-center px-3 rounded-[10px] font-sans text-[15px] font-semibold tracking-normal text-[#333333] hover:text-[#181818] hover:bg-white"
            >
              Why Fiber
            </a>
            <a
              href="/rent"
              onClick={(e) => {
                e.preventDefault();
                handleLink('/rent');
              }}
              className="min-h-[44px] flex items-center px-3 rounded-[10px] font-sans text-[15px] font-semibold tracking-normal text-[#333333] hover:text-[#181818] hover:bg-white"
            >
              Rent it
            </a>
            <a
              href="/sell"
              onClick={(e) => {
                e.preventDefault();
                handleLink('/sell');
              }}
              className="min-h-[44px] flex items-center px-3 rounded-[10px] font-sans text-[15px] font-semibold tracking-normal text-[#333333] hover:text-[#181818] hover:bg-white"
            >
              Seller desk
            </a>
            <a
              href="/matrix"
              onClick={(e) => {
                e.preventDefault();
                handleLink('/matrix');
              }}
              className="min-h-[44px] flex items-center px-3 rounded-[10px] font-sans text-[15px] font-semibold tracking-normal text-[#333333] hover:text-[#181818] hover:bg-white"
            >
              State matrix
            </a>
            <button
              type="button"
              onClick={() => handleLink('/sell')}
              className="mt-2 min-h-[44px] w-full flex items-center justify-center rounded-[12px] bg-[#B23C00] px-4 py-2.5 font-display text-[15px] font-bold tracking-normal text-white sticker-cutout-sm"
            >
              Create handoff
            </button>
          </nav>
        </div>
      )}
    </header>
  );
}
