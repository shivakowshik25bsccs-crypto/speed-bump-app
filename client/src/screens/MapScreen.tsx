import React, { useMemo, useState } from 'react';
import { Filter, Plus, RefreshCw } from 'lucide-react';
import {
  DemoBadge,
  HazardTypeChip,
  SeverityBadge,
  StatusBadge,
} from '../components/HazardBadge';
import { HazardMap } from '../components/HazardMap';
import { useLiveSafety } from '../context/LiveSafetyContext';
import {
  HAZARD_META,
  type AppScreen,
  type HazardType,
  type Severity,
  type VerificationStatus,
} from '../types';
import { formatDistance } from '../utils/geo';

interface MapScreenProps {
  onSelectHazard: (hazardId: string) => void;
  onNavigate: (screen: AppScreen) => void;
}

export const MapScreen: React.FC<MapScreenProps> = ({
  onSelectHazard,
  onNavigate,
}) => {
  const {
    hazards,
    userLocation,
    requestSingleLocation,
    refreshHazards,
    loadingHazards,
    includeDemo,
    setIncludeDemo,
    prefs,
  } = useLiveSafety();

  const [typeFilter, setTypeFilter] = useState<HazardType | ''>('');
  const [severityFilter, setSeverityFilter] = useState<Severity | ''>('');
  const [statusFilter, setStatusFilter] = useState<VerificationStatus | ''>('');
  const [focusedHazardId, setFocusedHazardId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    return hazards.filter((h) => {
      if (typeFilter && h.hazard_type !== typeFilter) return false;
      if (severityFilter && h.severity !== severityFilter) return false;
      if (statusFilter && h.verification_status !== statusFilter) return false;
      return true;
    });
  }, [hazards, severityFilter, statusFilter, typeFilter]);

  return (
    <div className="space-y-4">
      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-500 px-1">
            <Filter className="h-3.5 w-3.5" />
            Filters:
          </span>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as HazardType | '')}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700"
          >
            <option value="">All Types</option>
            {(Object.keys(HAZARD_META) as HazardType[]).map((t) => (
              <option key={t} value={t}>
                {HAZARD_META[t].label}
              </option>
            ))}
          </select>

          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value as Severity | '')}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700"
          >
            <option value="">All Severities</option>
            <option value="High">High</option>
            <option value="Medium">Medium</option>
            <option value="Low">Low</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as VerificationStatus | '')}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700"
          >
            <option value="">All Statuses</option>
            <option value="Pending">Pending</option>
            <option value="Verified">Verified</option>
            <option value="Resolved">Resolved</option>
          </select>

          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700">
            <input
              type="checkbox"
              checked={includeDemo}
              onChange={(e) => setIncludeDemo(e.target.checked)}
              className="accent-indigo-600"
            />
            Demo Data
          </label>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-slate-500">
            {filtered.length} marker{filtered.length === 1 ? '' : 's'}
          </span>
          <button
            type="button"
            onClick={() => void refreshHazards()}
            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
            title="Refresh map data"
          >
            <RefreshCw className={`h-4 w-4 ${loadingHazards ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => onNavigate('report')}
            className="inline-flex items-center gap-1 rounded-lg bg-orange-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-orange-600 transition"
          >
            <Plus className="h-3.5 w-3.5" />
            Report Here
          </button>
        </div>
      </div>

      {/* Map + Nearby Side List */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <HazardMap
            hazards={filtered}
            userLocation={userLocation}
            selectedHazardId={focusedHazardId}
            onSelectHazard={onSelectHazard}
            onLocateClick={() => void requestSingleLocation()}
            radiusMeters={userLocation ? prefs.alertRadiusMeters : undefined}
            heightClass="h-[520px] lg:h-[600px]"
          />
        </div>

        <div className="lg:col-span-4 flex flex-col max-h-[600px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 px-4 py-3 flex items-center justify-between">
            <h2 className="font-display text-sm font-extrabold text-[#0B1F3A]">
              Nearby Hazards List
            </h2>
            <span className="text-[11px] font-semibold text-slate-500">
              {userLocation ? 'Sorted by distance' : 'Latest reports'}
            </span>
          </div>
          <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
            {filtered.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No hazards match the selected filters.
              </div>
            ) : (
              filtered.map((h) => (
                <div
                  key={h.hazard_id}
                  onMouseEnter={() => setFocusedHazardId(h.hazard_id)}
                  className="p-3.5 hover:bg-orange-50/40 transition"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <HazardTypeChip type={h.hazard_type} compact />
                      <SeverityBadge severity={h.severity} />
                      {h.is_demo && <DemoBadge />}
                    </div>
                    {h.distance_meters !== undefined && (
                      <span className="text-xs font-extrabold text-[#0B1F3A] shrink-0">
                        {formatDistance(h.distance_meters)}
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-xs text-slate-600">
                    {h.description || 'Road hazard reported by community.'}
                  </p>
                  <div className="mt-2 flex items-center justify-between">
                    <StatusBadge status={h.verification_status} />
                    <button
                      type="button"
                      onClick={() => onSelectHazard(h.hazard_id)}
                      className="text-xs font-bold text-orange-600 hover:underline"
                    >
                      Details →
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
