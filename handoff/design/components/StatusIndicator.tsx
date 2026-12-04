import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Lock,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { SemanticTone } from '../domain/escrow';

export const TONE_STYLES: Record<
  SemanticTone,
  {
    text: string;
    surface: string;
    border: string;
    bar: string;
    stickerBg: string;
    stickerText: string;
  }
> = {
  amber: {
    text: 'text-[#8C4500]',
    surface: 'bg-[#FFF5DF]',
    border: 'border-[#E6B86A]',
    bar: 'bg-[#D97706]',
    stickerBg: 'bg-[#FFD60A]',
    stickerText: 'text-[#141414]',
  },
  mint: {
    text: 'text-[#0B6E3D]',
    surface: 'bg-[#E6F8EE]',
    border: 'border-[#7CD4A6]',
    bar: 'bg-[#0B7A43]',
    stickerBg: 'bg-[#38E577]',
    stickerText: 'text-[#141414]',
  },
  blue: {
    text: 'text-[#1842B6]',
    surface: 'bg-[#EAF0FF]',
    border: 'border-[#93B0FA]',
    bar: 'bg-[#1842B6]',
    stickerBg: 'bg-[#7D82FF]',
    stickerText: 'text-[#141414]',
  },
  neutral: {
    text: 'text-[#3F3F46]',
    surface: 'bg-[#EFEFEF]',
    border: 'border-[#CCCCCC]',
    bar: 'bg-[#52525B]',
    stickerBg: 'bg-[#E5E5E5]',
    stickerText: 'text-[#141414]',
  },
  red: {
    text: 'text-[#B91C1C]',
    surface: 'bg-[#FDECEC]',
    border: 'border-[#F3A5A5]',
    bar: 'bg-[#C41E1E]',
    stickerBg: 'bg-[#FF6B6B]',
    stickerText: 'text-[#141414]',
  },
};

export function ToneIcon({
  tone,
  className = 'w-4 h-4 shrink-0',
}: {
  tone: SemanticTone;
  className?: string;
}) {
  switch (tone) {
    case 'amber':
      return <Clock className={className} aria-hidden="true" />;
    case 'mint':
      return <ShieldCheck className={className} aria-hidden="true" />;
    case 'blue':
      return <CheckCircle2 className={className} aria-hidden="true" />;
    case 'neutral':
      return <RotateCcw className={className} aria-hidden="true" />;
    case 'red':
      return <AlertTriangle className={className} aria-hidden="true" />;
  }
}

export function StatusLabel({
  tone,
  label,
  isLive = false,
}: {
  tone: SemanticTone;
  label: string;
  isLive?: boolean;
}) {
  const styles = TONE_STYLES[tone];
  return (
    <span className={`inline-flex items-center gap-1.5 text-sm font-bold ${styles.text}`}>
      <ToneIcon tone={tone} className="w-4 h-4 shrink-0" />
      <span>{label}</span>
      {isLive && <span className="sr-only">(checking live status)</span>}
    </span>
  );
}

export function EscrowProgressRail({
  step,
  tone,
}: {
  step: 0 | 1 | 2 | 3;
  tone: SemanticTone;
}) {
  const stages = [
    { id: 1, title: '01. Locked' },
    { id: 2, title: '02. Inspected' },
    { id: 3, title: '03. Released' },
  ];

  const toneStyle = TONE_STYLES[tone];

  return (
    <div aria-label="Escrow progress" className="space-y-2">
      <div className="grid grid-cols-3 gap-2">
        {stages.map((s) => {
          const reached = step >= s.id;
          const isCurrent = step === s.id;
          return (
            <div key={s.id} className="space-y-1.5">
              <div className="h-2 w-full rounded-full bg-[#E6E6E6] overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-200 ${
                    reached ? toneStyle.bar : 'bg-transparent'
                  }`}
                  style={{ width: reached ? '100%' : '0%' }}
                />
              </div>
              <div
                className={`text-xs font-mono font-medium tabular-nums flex items-center gap-1 ${
                  isCurrent
                    ? `${toneStyle.text} font-bold`
                    : reached
                    ? 'text-[#181818]'
                    : 'text-[#525252]'
                }`}
              >
                {s.id === 1 && reached && (
                  <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
                )}
                <span>{s.title}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
