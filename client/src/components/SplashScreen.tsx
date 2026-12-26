import React, { useEffect, useState } from 'react';
import { Navigation, ShieldCheck, Waves } from 'lucide-react';

export const SplashScreen: React.FC<{ onComplete: () => void }> = ({ onComplete }) => {
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    const t1 = window.setTimeout(() => setExiting(true), 1150);
    const t2 = window.setTimeout(() => onComplete(), 1550);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [onComplete]);

  return (
    <div
      className={`fixed inset-0 z-[200] flex flex-col items-center justify-center bg-gradient-to-br from-[#061224] via-[#0B1F3A] to-[#193A66] text-white transition-opacity duration-400 ${
        exiting ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="relative flex flex-col items-center">
        <div className="absolute -inset-12 rounded-full bg-orange-500/20 blur-3xl" />
        <div className="relative flex h-24 w-24 items-center justify-center rounded-3xl bg-gradient-to-br from-orange-500 to-orange-600 shadow-2xl shadow-orange-500/40 animate-sb-float">
          <Waves className="h-12 w-12 text-white stroke-[2.4]" />
          <span className="absolute -bottom-1 -right-1 flex h-8 w-8 items-center justify-center rounded-full border-2 border-[#0B1F3A] bg-emerald-500 shadow">
            <ShieldCheck className="h-4 w-4 text-white" />
          </span>
        </div>

        <h1 className="mt-7 font-display text-4xl font-extrabold tracking-tight">
          SpeedBump <span className="text-orange-400">Map</span>
        </h1>
        <p className="mt-2 max-w-xs text-center text-sm font-medium text-slate-300">
          AI-Powered Road Hazard Detection &amp; Live Driver Safety
        </p>

        <div className="mt-8 flex items-center gap-2 text-xs font-medium text-slate-300/90">
          <Navigation className="h-3.5 w-3.5 text-orange-400 animate-pulse" />
          <span>Initializing hazard network &amp; safety engine…</span>
        </div>
        <div className="mt-3 h-1.5 w-48 overflow-hidden rounded-full bg-white/15">
          <div className="h-full w-full origin-left animate-[sb-progress_1.15s_ease-out_forwards] rounded-full bg-gradient-to-r from-orange-400 to-emerald-400" />
        </div>
      </div>

      <button
        type="button"
        onClick={onComplete}
        className="mt-10 rounded-full border border-white/15 px-4 py-1.5 text-xs text-slate-300 hover:bg-white/10 transition"
      >
        Skip intro
      </button>

      <style>{`
        @keyframes sb-progress {
          from { transform: scaleX(0.08); }
          to { transform: scaleX(1); }
        }
      `}</style>
    </div>
  );
};
