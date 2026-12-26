import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Flame,
  RefreshCw,
  Share2,
  ShieldCheck,
} from 'lucide-react';
import { api } from '../api';
import {
  DemoBadge,
  HazardTypeChip,
  SeverityBadge,
  StatusBadge,
} from '../components/HazardBadge';
import { HazardMap } from '../components/HazardMap';
import { useAuth } from '../context/AuthContext';
import {
  HAZARD_META,
  type AdminSummaryResponse,
  type AppScreen,
  type HazardType,
  type VerificationStatus,
} from '../types';

interface AdminScreenProps {
  onSelectHazard: (hazardId: string) => void;
  onNavigate: (screen: AppScreen) => void;
}

export const AdminScreen: React.FC<AdminScreenProps> = ({
  onSelectHazard,
  onNavigate,
}) => {
  const { user } = useAuth();
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [includeDemo, setIncludeDemo] = useState(true);
  const [data, setData] = useState<AdminSummaryResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState<'csv' | 'pdf' | 'share' | null>(null);
  const [shareNote, setShareNote] = useState<string | null>(null);

  const loadSummary = useCallback(async () => {
    if (!user || user.role !== 'admin') return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.adminSummary({
        from: fromDate || undefined,
        to: toDate || undefined,
        includeDemo,
      });
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load municipal dashboard.');
    } finally {
      setLoading(false);
    }
  }, [fromDate, includeDemo, toDate, user]);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  if (!user || user.role !== 'admin') {
    return (
      <div className="mx-auto max-w-lg rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0B1F3A] text-orange-400">
          <Building2 className="h-7 w-7" />
        </div>
        <h1 className="mt-4 font-display text-xl font-extrabold text-[#0B1F3A]">
          Municipal Authority Access
        </h1>
        <p className="mt-2 text-xs text-slate-500">
          This dashboard is restricted to verified municipal administrators. Sign in with an administrator account to inspect analytics and export CSV/PDF reports.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('auth')}
          className="mt-5 rounded-xl bg-orange-500 px-5 py-3 text-xs font-extrabold text-white shadow hover:bg-orange-600"
        >
          Sign In as Administrator
        </button>
      </div>
    );
  }

  const handleStatusChange = async (hazardId: string, nextStatus: VerificationStatus) => {
    try {
      await api.adminUpdateStatus(hazardId, nextStatus);
      await loadSummary();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update status.');
    }
  };

  const handleExport = async (format: 'csv' | 'pdf') => {
    setExporting(format);
    setError(null);
    try {
      await api.downloadAdminExport(format, {
        from: fromDate || undefined,
        to: toDate || undefined,
        includeDemo,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setExporting(null);
    }
  };

  const handleShareGeoJson = async () => {
    setExporting('share');
    setShareNote(null);
    try {
      const pkg = await api.adminSharePackage({
        from: fromDate || undefined,
        to: toDate || undefined,
        includeDemo,
      });
      const blob = new Blob([JSON.stringify(pkg, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `speedbump-municipal-geojson-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setShareNote('Structured GeoJSON dispatch package downloaded (zero user PII included).');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create share package.');
    } finally {
      setExporting(null);
    }
  };

  const totalSev = data
    ? Math.max(1, data.bySeverity.High + data.bySeverity.Medium + data.bySeverity.Low)
    : 1;

  return (
    <div className="space-y-5">
      {/* Header & Exports */}
      <section className="rounded-3xl bg-gradient-to-br from-[#061224] via-[#0B1F3A] to-[#193A66] p-6 text-white shadow-xl">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-orange-300">
              <Building2 className="h-3.5 w-3.5" />
              Municipal Road Authority Console
            </span>
            <h1 className="mt-2 font-display text-2xl font-extrabold">
              Road Condition Analytics &amp; Dispatch
            </h1>
            <p className="mt-1 text-xs text-slate-300">
              {data?.dateRangeLabel ?? 'Loading…'} · Engine: {data?.engine ?? '—'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={exporting !== null}
              onClick={() => void handleExport('csv')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3.5 py-2 text-xs font-bold text-white hover:bg-white/25 transition disabled:opacity-50"
            >
              <FileSpreadsheet className="h-4 w-4 text-emerald-300" />
              {exporting === 'csv' ? 'Exporting…' : 'Export CSV'}
            </button>
            <button
              type="button"
              disabled={exporting !== null}
              onClick={() => void handleExport('pdf')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3.5 py-2 text-xs font-bold text-white hover:bg-white/25 transition disabled:opacity-50"
            >
              <FileText className="h-4 w-4 text-orange-300" />
              {exporting === 'pdf' ? 'Generating…' : 'Export PDF'}
            </button>
            <button
              type="button"
              disabled={exporting !== null}
              onClick={() => void handleShareGeoJson()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-orange-500 px-3.5 py-2 text-xs font-bold text-white hover:bg-orange-600 transition disabled:opacity-50"
            >
              <Share2 className="h-4 w-4" />
              Share GeoJSON
            </button>
          </div>
        </div>

        {/* Date Filters */}
        <div className="mt-5 flex flex-wrap items-end gap-3 border-t border-white/10 pt-4 text-xs">
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-300">
              From Date
            </label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="mt-1 rounded-lg border border-white/20 bg-white/10 px-2.5 py-1.5 text-white focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-300">
              To Date
            </label>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="mt-1 rounded-lg border border-white/20 bg-white/10 px-2.5 py-1.5 text-white focus:outline-none"
            />
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 font-semibold">
            <input
              type="checkbox"
              checked={includeDemo}
              onChange={(e) => setIncludeDemo(e.target.checked)}
              className="accent-orange-500"
            />
            Include Demo Records
          </label>
          <button
            type="button"
            onClick={() => void loadSummary()}
            className="inline-flex items-center gap-1 rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 font-semibold hover:bg-white/20"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          {(fromDate || toDate) && (
            <button
              type="button"
              onClick={() => {
                setFromDate('');
                setToDate('');
              }}
              className="text-orange-300 font-semibold hover:underline"
            >
              Clear dates
            </button>
          )}
        </div>
      </section>

      {error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-xs font-semibold text-red-700">
          {error}
        </div>
      )}
      {shareNote && (
        <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-semibold text-emerald-700">
          <Download className="h-4 w-4" />
          {shareNote}
        </div>
      )}

      {/* KPIs */}
      {data && (
        <>
          <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <span className="text-xs font-semibold text-slate-500">Total Reported</span>
              <p className="mt-1 font-display text-3xl font-extrabold text-[#0B1F3A]">
                {data.kpis.total}
              </p>
              <span className="text-[11px] text-slate-500">
                {data.kpis.liveRecords} live · {data.kpis.demoRecords} demo
              </span>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <span className="flex items-center gap-1 text-xs font-semibold text-slate-500">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" /> Verified
              </span>
              <p className="mt-1 font-display text-3xl font-extrabold text-emerald-600">
                {data.kpis.verified}
              </p>
              <span className="text-[11px] text-slate-500">Confirmed hazards</span>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <span className="flex items-center gap-1 text-xs font-semibold text-slate-500">
                <AlertTriangle className="h-3.5 w-3.5 text-red-600" /> Unresolved
              </span>
              <p className="mt-1 font-display text-3xl font-extrabold text-red-600">
                {data.kpis.unresolved}
              </p>
              <span className="text-[11px] text-slate-500">
                {data.kpis.highSeverity} high severity
              </span>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <span className="flex items-center gap-1 text-xs font-semibold text-slate-500">
                <CheckCircle2 className="h-3.5 w-3.5 text-blue-600" /> Resolved
              </span>
              <p className="mt-1 font-display text-3xl font-extrabold text-blue-600">
                {data.kpis.resolved}
              </p>
              <span className="text-[11px] text-slate-500">
                {data.kpis.pendingSensorEvents} sensor events queued
              </span>
            </div>
          </section>

          {/* Interactive Distribution Map + Charts */}
          <div className="grid gap-5 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <HazardMap
                hazards={data.hazards}
                userLocation={null}
                onSelectHazard={onSelectHazard}
                heightClass="h-[420px]"
              />
            </div>

            <div className="lg:col-span-5 space-y-4">
              {/* Severity Distribution */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
                <h2 className="font-display text-sm font-extrabold text-[#0B1F3A]">
                  Reports by Severity
                </h2>
                {(['High', 'Medium', 'Low'] as const).map((lvl) => {
                  const val = data.bySeverity[lvl];
                  const pct = Math.round((val / totalSev) * 100);
                  const bar =
                    lvl === 'High'
                      ? 'bg-red-600'
                      : lvl === 'Medium'
                        ? 'bg-orange-500'
                        : 'bg-slate-400';
                  return (
                    <div key={lvl}>
                      <div className="flex justify-between text-xs font-bold">
                        <span>{lvl} Risk</span>
                        <span>
                          {val} ({pct}%)
                        </span>
                      </div>
                      <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-slate-100">
                        <div className={`h-full rounded-full ${bar}`} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Type Breakdown */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-2">
                <h2 className="font-display text-sm font-extrabold text-[#0B1F3A]">
                  Reports by Category
                </h2>
                {(Object.keys(HAZARD_META) as HazardType[]).map((t) => (
                  <div
                    key={t}
                    className="flex items-center justify-between text-xs py-1 border-b border-slate-50 last:border-0"
                  >
                    <HazardTypeChip type={t} compact />
                    <span className="font-extrabold text-[#0B1F3A]">{data.byType[t]}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* High-Risk Hotspots */}
          <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="flex items-center gap-2 font-display text-base font-extrabold text-[#0B1F3A]">
              <Flame className="h-5 w-5 text-red-600" />
              High-Risk Road Locations (Clustered Hotspots)
            </h2>
            {data.hotspots.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">
                No active unresolved hotspots in the selected date range.
              </p>
            ) : (
              <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {data.hotspots.slice(0, 6).map((hs) => (
                  <div
                    key={hs.cellKey}
                    className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                          hs.riskLevel === 'Critical'
                            ? 'bg-red-600 text-white'
                            : hs.riskLevel === 'Elevated'
                              ? 'bg-orange-100 text-orange-800'
                              : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {hs.riskLevel}
                      </span>
                      <span className="font-extrabold text-[#0B1F3A]">
                        Score {hs.riskScore}
                      </span>
                    </div>
                    <p className="mt-2 font-mono text-[11px] text-slate-600">
                      {hs.latitude.toFixed(4)}, {hs.longitude.toFixed(4)}
                    </p>
                    <p className="mt-1 text-slate-600">
                      <strong>{hs.hazardCount}</strong> active ·{' '}
                      <strong>{hs.highSeverityCount}</strong> high-severity
                    </p>
                    <div className="mt-2">
                      <HazardTypeChip type={hs.primaryType} compact />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Manage All Reports Table */}
          <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 px-5 py-4 flex items-center justify-between">
              <h2 className="font-display text-base font-extrabold text-[#0B1F3A]">
                All Hazard Reports ({data.hazards.length})
              </h2>
              <span className="text-[11px] text-slate-500">
                Change status directly to coordinate repair crews
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Severity</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Coordinates</th>
                    <th className="px-4 py-3">Confidence</th>
                    <th className="px-4 py-3">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.hazards.map((h) => (
                    <tr key={h.hazard_id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          <HazardTypeChip type={h.hazard_type} compact />
                          {h.is_demo && <DemoBadge />}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <SeverityBadge severity={h.severity} />
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={h.verification_status} />
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-slate-600">
                        {h.latitude.toFixed(4)}, {h.longitude.toFixed(4)}
                      </td>
                      <td className="px-4 py-3 font-bold text-[#0B1F3A]">
                        {Math.round(h.confidence_score * 100)}%
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <select
                            value={h.verification_status}
                            onChange={(e) =>
                              void handleStatusChange(
                                h.hazard_id,
                                e.target.value as VerificationStatus,
                              )
                            }
                            className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold"
                          >
                            <option value="Pending">Pending</option>
                            <option value="Verified">Verified</option>
                            <option value="Resolved">Resolved</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => onSelectHazard(h.hazard_id)}
                            className="font-bold text-orange-600 hover:underline"
                          >
                            View
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
};
