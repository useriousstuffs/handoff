/**
 * Custom die-cut vinyl brand monogram for Handoff:
 * Two chunky rounded interlocking H-clasp limbs inside a tilted white-bordered badge.
 */
export function SealMark({
  className = 'w-6 h-6',
  state = 'locked',
}: {
  className?: string;
  state?: 'locked' | 'released' | 'open';
}) {
  const badgeFill =
    state === 'released'
      ? '#0B7A43'
      : state === 'open'
      ? '#181818'
      : '#E04E00';

  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* White vinyl die-cut outer badge */}
      <rect
        x="2"
        y="3"
        width="32"
        height="30"
        rx="9"
        transform="rotate(-4 18 18)"
        fill="#FFFFFF"
      />
      {/* Colored vinyl face */}
      <rect
        x="4.5"
        y="5.5"
        width="27"
        height="25"
        rx="7"
        transform="rotate(-4 18 18)"
        fill={badgeFill}
      />
      {/* Interlocking rounded H-handshake glyph */}
      <g
        stroke="#FFFFFF"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M12.5 11.5v13" />
        <path d="M23.5 11.5v13" />
        {state === 'released' ? (
          <path d="M12.5 18l3.5 3 7.5-6" />
        ) : (
          <path d="M12.5 18.2c2.2-1.8 4.6-1.8 5.5 0s3.3 1.8 5.5-0.2" />
        )}
      </g>
    </svg>
  );
}

export function EmptyReceiptIllustration({
  className = 'w-14 h-14',
}: {
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M16 10h32a2 2 0 0 1 2 2v42l-6-4-6 4-6-4-6 4-6-4-6 4V12a2 2 0 0 1 2-2Z" />
      <path d="M23 22h18" />
      <path d="M23 30h12" />
      <path d="M23 38h8" strokeDasharray="2 3" />
    </svg>
  );
}
