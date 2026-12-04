import React from 'react';

/**
 * Bespoke vector die-cut vinyl wordmark ("HANDOFF") inspired by stickers.gallery.
 * Built from continuous rounded tubular <path> geometry so the white vinyl outer
 * contour fuses seamlessly around all seven letters with zero <text> stroke artifacts.
 */
const HANDOFF_LETTER_PATHS = [
  // H: twin pill pillars + gently bowed clasp crossbar
  'M 78 54 L 78 166',
  'M 172 54 L 172 166',
  'M 78 111 Q 125 104 172 111',
  // A: continuous stadium arch + pill crossbar
  'M 228 166 L 228 106 C 228 52 332 52 332 106 L 332 166',
  'M 238 124 L 322 124',
  // N: swooping rounded ribbon
  'M 388 166 L 388 68 C 388 52 406 52 416 66 L 464 152 C 474 166 492 166 492 150 L 492 54',
  // D: rounded spine + full D-loop
  'M 550 54 L 598 54 C 646 54 660 80 660 110 C 660 140 646 166 598 166 L 550 166 Z',
  // O: chunky super-elliptical escrow ring
  'M 766 52 C 810 52 826 74 826 110 C 826 146 810 168 766 168 C 722 168 706 146 706 110 C 706 74 722 52 766 52 Z',
  // F1: rounded spine + top & mid pill arms
  'M 880 166 L 880 54 L 962 54',
  'M 880 112 L 942 112',
  // F2: matched trailing F nestled into the die-cut silhouette
  'M 1012 166 L 1012 54 L 1094 54',
  'M 1012 112 L 1074 112',
];

export function HandoffWordmarkSvg({
  variant = 'hero',
  className = 'w-full h-auto',
}: {
  variant?: 'hero' | 'drawer';
  className?: string;
}) {
  const fillColor = variant === 'hero' ? '#808080' : '#707070';
  const strokeColor = variant === 'hero' ? '#FFFFFF' : '#EAEAEA';
  const innerHighlight = variant === 'hero' ? '#929292' : '#7E7E7E';

  return (
    <svg
      viewBox="30 14 1112 192"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label="Handoff"
      style={{
        filter:
          variant === 'hero'
            ? 'drop-shadow(0 12px 20px rgba(0, 0, 0, 0.11))'
            : 'drop-shadow(0 8px 16px rgba(0, 0, 0, 0.18))',
      }}
    >
      {/* Pass 1: Continuous fused white vinyl die-cut backing */}
      <g
        stroke={strokeColor}
        strokeWidth="64"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {HANDOFF_LETTER_PATHS.map((d, i) => (
          <path key={`bg-${i}`} d={d} />
        ))}
      </g>

      {/* Pass 2: Matte vinyl tubular body */}
      <g
        stroke={fillColor}
        strokeWidth="36"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {HANDOFF_LETTER_PATHS.map((d, i) => (
          <path key={`fg-${i}`} d={d} />
        ))}
      </g>

      {/* Pass 3: Subtle tactile vinyl sheen along the top ridge */}
      <g
        stroke={innerHighlight}
        strokeWidth="6"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity="0.45"
        transform="translate(0, -8)"
      >
        <path d="M 244 74 C 266 56 294 56 316 74" />
        <path d="M 562 60 L 598 60 C 626 60 642 70 648 84" />
        <path d="M 730 66 C 750 56 782 56 802 66" />
        <path d="M 888 60 L 954 60" />
        <path d="M 1020 60 L 1086 60" />
      </g>
    </svg>
  );
}

export type StickerColor = 'orange' | 'mint' | 'canary' | 'periwinkle' | 'ink';

const STICKER_PALETTE: Record<
  StickerColor,
  { bg: string; text: string; border: string }
> = {
  orange: { bg: '#B23C00', text: '#FFFFFF', border: '#FFFFFF' },
  mint: { bg: '#38E577', text: '#141414', border: '#141414' },
  canary: { bg: '#FFD60A', text: '#141414', border: '#141414' },
  periwinkle: { bg: '#7D82FF', text: '#141414', border: '#141414' },
  ink: { bg: '#181818', text: '#F5F5F5', border: '#9E3300' },
};

export function VinylSticker({
  label,
  sublabel,
  color = 'orange',
  rotateClass = '-rotate-2',
  onClick,
  className = '',
}: {
  label: string;
  sublabel?: string;
  color?: StickerColor;
  rotateClass?: string;
  onClick?: () => void;
  className?: string;
}) {
  const palette = STICKER_PALETTE[color];
  const baseClass = `inline-flex flex-col items-center justify-center rounded-[12px] px-3.5 py-2 font-condensed uppercase leading-none tracking-wide select-none transition-transform duration-150 ${rotateClass} ${
    onClick ? 'cursor-pointer hover:scale-105 hover:rotate-0 active:scale-95' : ''
  } ${className}`;

  const style: React.CSSProperties = {
    backgroundColor: palette.bg,
    color: palette.text,
    boxShadow: `0 0 0 2.5px ${palette.border}, 0 6px 14px rgba(0, 0, 0, 0.18)`,
  };

  if (onClick) {
    return (
      <button type="button" onClick={onClick} style={style} className={baseClass}>
        <span className="text-sm sm:text-base font-extrabold whitespace-nowrap">
          {label}
        </span>
        {sublabel && (
          <span className="text-[11px] font-bold opacity-90 whitespace-nowrap mt-0.5">
            {sublabel}
          </span>
        )}
      </button>
    );
  }

  return (
    <div style={style} className={baseClass}>
      <span className="text-sm sm:text-base font-extrabold whitespace-nowrap">
        {label}
      </span>
      {sublabel && (
        <span className="text-[11px] font-bold opacity-90 whitespace-nowrap mt-0.5">
          {sublabel}
        </span>
      )}
    </div>
  );
}
