import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  MapPin,
  Navigation,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  DemoBadge,
  HazardTypeChip,
  SeverityBadge,
  StatusBadge,
} from '../components/HazardBadge';
import { SensorMonitor } from '../components/SensorMonitor';
import { useLiveSafety } from '../context/LiveSafetyContext';
import type { AppScreen } from '../types';
import { formatDistance, formatRelativeTime } from '../utils/geo';

interface HomeScreenProps {
  onNavigate: (screen: AppScreen) => void;
  onSelectHazard: (hazardId: string) => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  onNavigate,
  onSelectHazard,
}) => {
  const {
    hazards,
    stats,
    loadingHazards,
    hazardsError,
    refreshHazards,
    gpsTracking,
    gpsError,
    startGpsTracking,
    stopGpsTracking,
    simulateLocation,
    includeDemo,
    setIncludeDemo,
  } = useLiveSafety();

  const nearbyList = hazards.filter((h) => h.verification_status !== 'Resolved').slice(0, 6);

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0B1F3A] via-[#102A4C] to-[#193A66] p-6 text-white shadow-xl">
        <div className="pointer-events-none absolute -right-12 -top-12 h-56 w-56 rounded-full bg-orange-500/20 blur-3xl" />
        <div className="relative flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
          <div className="max-w-xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-orange-300">
              <Sparkles className="h-3.5 w-3.5" />
              Real-Time Road Safety Intelligence
            </span>
            <h1 className="mt-3 font-display text-2xl font-extrabold tracking-tight sm:text-3xl">
              Drive ahead of potholes &amp; unmarked speed bumps.
            </h1>
            <p className="mt-2 text-sm text-slate-300 leading-relaxed">
              Report hazards in one tap, verify nearby road conditions, or enable sensor-assisted bump monitoring with explicit privacy consent.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => onNavigate('report')}
              className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-orange-500 to-orange-600 px-5 py-3.5 text-sm font-extrabold text-white shadow-lg shadow-orange-500/35 hover:from-orange-600 hover:to-orange-700 active:scale-[0.98] transition"
            >
              <Plus className="h-5 w-5 stroke-[2.8]" />
              Report Hazard
            </button>
            <button
              type="button"
              onClick={gpsTracking ? stopGpsTracking : startGpsTracking}
              className={`inline-flex items-center gap-2 rounded-2xl border px-4 py-3.5 text-sm font-bold transition ${
                gpsTracking
                  ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                  : 'border-white/20 bg-white/10 text-white hover:bg-white/20'
              }`}
            >
              <Navigation className={`h-4 w-4 ${gpsTracking ? 'animate-pulse' : ''}`} />
              {gpsTracking ? 'Stop GPS Alerts' : 'Start Drive Alerts'}
            </button>
          </div>
        </div>

        {/* Helpful simulator for desktop alert testing */}
        <div className="relative mt-4 flex flex-wrap items-center gap-2 border-t border-white/10 pt-3 text-xs text-slate-300">
          <span>Testing on desktop without GPS?</span>
          <button
            type="button"
            onClick={() => simulateLocation({ lat: 12.9716, lng: 77.5946 })}
            className="rounded-lg bg-white/10 px-2.5 py-1 font-semibold text-white hover:bg-white/20 transition"
          >
            Simulate Drive Near Demo Corridor
          </button>
          {gpsError && (
            <span className="text-amber-300 font-medium">{gpsError}</span>
          )}
        </div>
      </section>

      {/* KPI Stat Cards */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Reported Hazards</span>
            <MapPin className="h-4 w-4 text-[#0B1F3A]" />
          </div>
          <p className="mt-2 font-display text-3xl font-extrabold text-[#0B1F3A]">
            {stats.total}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            {stats.demoCount > 0 ? `${stats.demoCount} demo · ${stats.total - stats.demoCount} live` : 'All verified live reports'}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Verified Reports</span>
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 font-display text-3xl font-extrabold text-emerald-600">
            {stats.verified}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">Community-confirmed</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>High-Risk Active</span>
            <AlertTriangle className="h-4 w-4 text-red-600" />
          </div>
          <p className="mt-2 font-display text-3xl font-extrabold text-red-600">
            {stats.highSeverity}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">Unresolved urgent spots</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Resolved Roads</span>
            <CheckCircle2 className="h-4 w-4 text-blue-600" />
          </div>
          <p className="mt-2 font-display text-3xl font-extrabold text-blue-600">
            {stats.resolved}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">Marked repaired</p>
        </div>
      </section>

      {/* Main Content Split: Nearby Hazards + Sensor Engine */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="lg:col-span-7 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-extrabold text-[#0B1F3A]">
                Nearby Active Hazards
              </h2>
              <p className="text-xs text-slate-500">
                Tap any hazard to inspect details or verify it on the road.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600">
                <input
                  type="checkbox"
                  checked={includeDemo}
                  onChange={(e) => setIncludeDemo(e.target.checked)}
                  className="accent-indigo-600"
                />
                Show Demo Data
              </label>
              <button
                type="button"
                onClick={() => void refreshHazards()}
                className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
              >
                <RefreshCw className={`h-3 w-3 ${loadingHazards ? 'animate-spin' : ''}`} />
                Refresh
              </button>
              <button
                type="button"
                onClick={() => onNavigate('map')}
                className="inline-flex items-center gap-1 text-xs font-bold text-orange-600 hover:text-orange-700"
              >
                Open Map <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {hazardsError && (
            <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-xs font-medium text-red-700">
              {hazardsError}
            </div>
          )}

          {loadingHazards && hazards.length === 0 ? (
            <div className="space-y-3">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="h-24 animate-pulse rounded-2xl border border-slate-200 bg-white"
                />
              ))}
            </div>
          ) : nearbyList.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
              <p className="text-sm font-bold text-slate-700">
                No active hazards found in this view.
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Toggle demo data on or report a road hazard you spotted.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {nearbyList.map((h) => (
                <button
                  key={h.hazard_id}
                  type="button"
                  onClick={() => onSelectHazard(h.hazard_id)}
                  className="w-full rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm hover:border-orange-300 hover:shadow-md transition"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <HazardTypeChip type={h.hazard_type} compact />
                      <SeverityBadge severity={h.severity} />
                      <StatusBadge status={h.verification_status} />
                      {h.is_demo && <DemoBadge />}
                    </div>
                    <span className="text-xs font-extrabold text-[#0B1F3A]">
                      {h.distance_meters !== undefined
                        ? formatDistance(h.distance_meters)
                        : formatRelativeTime(h.created_at)}
                    </span>
                  </div>
                  <p className="mt-2 line-clamp-2 text-xs text-slate-600 leading-relaxed">
                    {h.description || 'Community road hazard report awaiting notes.'}
                  </p>
                  <div className="mt-2.5 flex items-center justify-between text-[11px] font-medium text-slate-400">
                    <span>
                      {h.latitude.toFixed(4)}, {h.longitude.toFixed(4)} · Confidence{' '}
                      {Math.round(h.confidence_score * 100)}%
                    </span>
                    <span className="text-orange-600 font-bold">
                      +{h.confirmations} confirmations →
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="lg:col-span-5 space-y-4">
          <SensorMonitor onOpenManualReport={() => onNavigate('report')} />

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="font-display text-sm font-extrabold text-[#0B1F3A]">
              Demo vs. Verified Real-World Data
            </h3>
            <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
              Preloaded sample records are tagged with an indigo{' '}
              <span className="rounded bg-indigo-50 px-1 font-bold text-indigo-700 border border-indigo-200">
                DEMO
              </span>{' '}
              badge so you can evaluate maps, alerts, and exports immediately. Any report you submit is stored separately as a live crowd-sourced report.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
};
