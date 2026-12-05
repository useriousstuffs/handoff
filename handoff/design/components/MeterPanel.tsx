import { useCallback, useEffect, useRef, useState } from 'react';
import { Pause, Play, Timer } from 'lucide-react';
import { useHandoffStore } from '../state/HandoffStore';

interface SessionView {
  id: string;
  status: 'RUNNING' | 'COMPLETED' | 'FAILED';
  asset: string;
  amountPerUnit: string;
  maxUnits: number;
  unitsUsed: number;
  unitsRemaining: number;
  spent: string;
  remainingCap: string;
  lastError?: string;
  ticks: Array<{ paymentHash: string; status: string; at: string }>;
}

const MAX_UNITS = 12;

/**
 * Meter mode: pay per unit of use with invoice-free (keysend) payments instead of
 * locking the whole price up front. Every tick is a real Fiber payment, so the
 * seller is paid for exactly what ran and the buyer never prepays.
 */
export function MeterPanel({
  handoffId,
  enabled = true,
}: {
  handoffId: string;
  enabled?: boolean;
}) {
  const { assetLabel } = useHandoffStore();
  const [units, setUnits] = useState(4);
  const [session, setSession] = useState<SessionView | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopTimer = useCallback(() => {
    if (timer.current) {
      clearInterval(timer.current);
      timer.current = null;
    }
  }, []);

  useEffect(() => stopTimer, [stopTimer]);


  const tick = useCallback(async (id: string) => {
    const response = await fetch(`/api/sessions/${id}/tick`, { method: 'POST' });
    const payload = await response.json();
    if (!response.ok) {
      setError(payload?.error?.message ?? 'Meter tick failed');
      return null;
    }
    return payload.data as SessionView;
  }, []);

  const start = async () => {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch('/api/sessions', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ handoffId, maxUnits: units }),
      });
      const payload = await response.json();
      if (!response.ok) {
        setError(payload?.error?.message ?? 'Could not start the meter');
        return;
      }
      const started = payload.data as SessionView;
      setSession(started);

      let remaining = started.unitsRemaining;
      timer.current = setInterval(async () => {
        if (!timer.current || remaining <= 0) return;
        const next = await tick(started.id);
        if (!next) {
          stopTimer();
          return;
        }
        remaining = next.unitsRemaining;
        setSession(next);
        if (next.status !== 'RUNNING' || next.unitsRemaining <= 0) stopTimer();
      }, 4000);
    } finally {
      setBusy(false);
    }
  };

  const stop = async () => {
    stopTimer();
    if (!session) return;
    setBusy(true);
    try {
      const response = await fetch(`/api/sessions/${session.id}/stop`, { method: 'POST' });
      const payload = await response.json();
      if (response.ok) setSession(payload.data as SessionView);
    } finally {
      setBusy(false);
    }
  };


  const running = session?.status === 'RUNNING';

  // Metering is a rental affordance: it makes no sense on a listing that is
  // already sold or cancelled.
  if (!enabled && !session) return null;


  return (
    <section className="rounded-[18px] bg-white shadow-[0_2px_10px_rgba(0,0,0,0.06)] p-5 sm:p-6 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="font-condensed text-xs font-extrabold uppercase tracking-wider text-[#9E3300]">
            Meter mode
          </div>
          <h2 className="font-display text-lg font-bold text-[#181818]">Rent it by the unit</h2>
          <p className="text-sm leading-relaxed text-[#454545]">
            Pay per unit with invoice-free Fiber payments. Nothing is locked up front: the meter
            stops the moment you stop it.
          </p>
        </div>
        <Timer className="w-5 h-5 text-[#9E3300] shrink-0" aria-hidden="true" />
      </div>

      {!session && (
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-xs font-bold text-[#181818]">
            Units to authorise
            <select
              value={units}
              onChange={(event) => setUnits(Number(event.target.value))}
              className="ml-2 min-h-[40px] rounded-[10px] border border-[#CCCCCC] bg-white px-2 font-mono text-sm"
            >
              {Array.from({ length: MAX_UNITS }, (_, index) => index + 1).map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            onClick={start}
            disabled={busy}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-[12px] bg-[#B23C00] px-4 py-2 font-condensed text-sm font-extrabold uppercase tracking-wider text-white hover:bg-[#9A3300] disabled:opacity-60"
          >
            <Play className="w-3.5 h-3.5" aria-hidden="true" />
            Start meter
          </button>
        </div>
      )}

      {session && (
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-[12px] bg-[#F5F5F5] px-2 py-2">
              <div className="font-mono text-lg font-bold text-[#181818] tabular-nums">
                {session.unitsUsed}/{session.maxUnits}
              </div>
              <div className="text-[11px] text-[#525252]">units used</div>
            </div>
            <div className="rounded-[12px] bg-[#F5F5F5] px-2 py-2">
              <div className="font-mono text-lg font-bold text-[#181818] tabular-nums">
                {session.spent} {assetLabel}
              </div>
              <div className="text-[11px] text-[#525252]">paid so far</div>
            </div>
            <div className="rounded-[12px] bg-[#F5F5F5] px-2 py-2">
              <div className="font-mono text-lg font-bold text-[#181818] tabular-nums">
                {session.amountPerUnit} {assetLabel}
              </div>
              <div className="text-[11px] text-[#525252]">per unit</div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center rounded-[10px] px-2.5 py-1 font-condensed text-xs font-extrabold uppercase tracking-wider ${
                running ? 'bg-[#E7F6EC] text-[#0B6E3D]' : 'bg-[#EFEFEF] text-[#525252]'
              }`}
            >
              {running
                ? 'Meter running'
                : session.status === 'FAILED'
                  ? 'Meter failed'
                  : 'Meter stopped'}
            </span>
            {running && (
              <button
                type="button"
                onClick={stop}
                disabled={busy}
                className="min-h-[40px] inline-flex items-center gap-2 rounded-[10px] bg-[#181818] px-3 py-1.5 text-xs font-bold text-white disabled:opacity-60"
              >
                <Pause className="w-3 h-3" aria-hidden="true" />
                Stop meter
              </button>
            )}
            <span className="font-mono text-[11px] text-[#525252]">
              {session.ticks.length} payments · {session.id}
            </span>
          </div>

          {session.lastError && (
            <p className="text-xs font-semibold text-[#B91C1C]">{session.lastError}</p>
          )}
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

