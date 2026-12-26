import React from 'react';
import { AlertTriangle, Volume2, X } from 'lucide-react';
import { useLiveSafety } from '../context/LiveSafetyContext';
import { HAZARD_META } from '../types';
import { formatDistance } from '../utils/geo';

export const AlertOverlay: React.FC<{
  onViewHazard: (hazardId: string) => void;
}> = ({ onViewHazard }) => {
  const { activeAlert, dismissActiveAlert, speakAlert } = useLiveSafety();

  if (!activeAlert) return null;

  const isHigh = activeAlert.severity === 'High';
  const meta = HAZARD_META[activeAlert.hazard_type];

  return (
    <div
      role="alert"
      aria-live="assertive"
      className="fixed top-4 left-1/2 z-[120] w-[calc(100%-1.5rem)] max-w-lg -translate-x-1/2 animate-sb-slide-up"
    >
      <div
        className={`flex items-start gap-3 rounded-2xl border p-4 shadow-2xl ${
          isHigh
            ? 'border-red-400 bg-red-600 text-white'
            : 'border-orange-300 bg-[#0B1F3A] text-white'
        }`}
      >
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
            isHigh ? 'bg-white/20' : 'bg-orange-500'
          }`}
        >
          <AlertTriangle className="h-5 w-5 text-white" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="text-xs font-extrabold uppercase tracking-wider text-white/90">
              {activeAlert.severity} Hazard Ahead
            </span>
            {activeAlert.isDemo && (
              <span className="rounded bg-white/20 px-1.5 py-0.5 text-[10px] font-bold">
                DEMO
              </span>
            )}
          </div>
          <p className="mt-0.5 text-sm font-bold leading-snug">
            {meta.label} — {formatDistance(activeAlert.distanceMeters)} away
          </p>
          <div className="mt-2 flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onViewHazard(activeAlert.hazard_id);
                dismissActiveAlert();
              }}
              className="rounded-lg bg-white px-2.5 py-1 text-xs font-bold text-[#0B1F3A] hover:bg-slate-100 transition"
            >
              View Details
            </button>
            <button
              type="button"
              onClick={() => speakAlert(activeAlert.message)}
              className="inline-flex items-center gap-1 rounded-lg bg-white/15 px-2.5 py-1 text-xs font-semibold text-white hover:bg-white/25 transition"
            >
              <Volume2 className="h-3.5 w-3.5" />
              Repeat
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={dismissActiveAlert}
          aria-label="Dismiss hazard alert"
          className="rounded-lg p-1 text-white/80 hover:bg-white/15 hover:text-white transition"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
};
