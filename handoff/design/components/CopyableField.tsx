import { useRef, useState } from 'react';
import { Check, Copy, AlertCircle } from 'lucide-react';
import { truncateMiddle } from '../domain/escrow';

interface CopyableFieldProps {
  label: string;
  value: string;
  accessibleName: string;
  truncate?: boolean;
  forceCopyFailure?: boolean;
}

export function CopyableField({
  label,
  value,
  accessibleName,
  truncate = true,
  forceCopyFailure = false,
}: CopyableFieldProps) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  const inputRef = useRef<HTMLInputElement>(null);

  const handleCopy = async () => {
    if (forceCopyFailure) {
      setStatus('failed');
      setTimeout(() => inputRef.current?.select(), 30);
      return;
    }

    try {
      if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') {
        throw new Error('Clipboard unavailable');
      }
      await navigator.clipboard.writeText(value);
      setStatus('copied');
      setTimeout(() => setStatus('idle'), 2000);
    } catch {
      setStatus('failed');
      setTimeout(() => inputRef.current?.select(), 30);
    }
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-semibold text-[#525252]">{label}</span>
        {status === 'copied' && (
          <span className="text-xs font-bold text-[#0B6E3D]" role="status">
            Copied
          </span>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 rounded-[12px] border border-[#D8D8D8] bg-white px-3 min-h-[44px]">
        <code className="font-mono text-xs text-[#181818] truncate select-all">
          {truncate ? truncateMiddle(value, 16, 12) : value}
        </code>
        <button
          type="button"
          onClick={handleCopy}
          aria-label={accessibleName}
          className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center gap-1.5 rounded-[8px] bg-[#F3F3F3] px-2.5 text-xs font-semibold text-[#181818] hover:bg-[#E5E5E5] transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-[#9E3300]"
        >
          {status === 'copied' ? (
            <>
              <Check className="w-3.5 h-3.5 text-[#0B6E3D]" aria-hidden="true" />
              <span className="text-[#0B6E3D]">Copied</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>

      {status === 'failed' && (
        <div
          className="rounded-[12px] border border-[#E6B86A] bg-[#FFF5DF] p-2.5 space-y-1.5"
          role="alert"
        >
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#8C4500]">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Clipboard blocked. Copy manually below:</span>
          </div>
          <input
            ref={inputRef}
            type="text"
            readOnly
            value={value}
            aria-label={`${label} manual copy field`}
            onFocus={(e) => e.currentTarget.select()}
            className="w-full rounded-[8px] border border-[#D8D8D8] bg-white px-2.5 py-1.5 font-mono text-xs text-[#181818] focus-visible:outline-2 focus-visible:outline-[#9E3300]"
          />
        </div>
      )}
    </div>
  );
}
