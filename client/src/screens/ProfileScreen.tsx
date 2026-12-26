import React, { useState } from 'react';
import {
  Building2,
  CheckCircle2,
  LogIn,
  LogOut,
  MapPin,
  Server,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import { getApiBaseUrl, setApiBaseUrl } from '../api';
import {
  DemoBadge,
  HazardTypeChip,
  SeverityBadge,
  StatusBadge,
} from '../components/HazardBadge';
import { useAuth } from '../context/AuthContext';
import { useLiveSafety } from '../context/LiveSafetyContext';
import type { AppScreen } from '../types';
import { formatRelativeTime } from '../utils/geo';

interface ProfileScreenProps {
  onNavigate: (screen: AppScreen) => void;
  onSelectHazard: (hazardId: string) => void;
}

export const ProfileScreen: React.FC<ProfileScreenProps> = ({
  onNavigate,
  onSelectHazard,
}) => {
  const { user, profile, logout } = useAuth();
  const { gpsTracking, stopGpsTracking, startGpsTracking, dbEngine, refreshHazards } =
    useLiveSafety();
  const [serverUrl, setServerUrl] = useState(() => getApiBaseUrl());
  const [serverSaved, setServerSaved] = useState(false);

  const handleSaveServerUrl = (e: React.FormEvent) => {
    e.preventDefault();
    setApiBaseUrl(serverUrl);
    setServerSaved(true);
    void refreshHazards();
    window.setTimeout(() => setServerSaved(false), 2000);
  };

  if (!user) {
    return (
      <div className="mx-auto max-w-lg rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0B1F3A] text-orange-400">
          <UserIcon className="h-7 w-7" />
        </div>
        <h1 className="mt-4 font-display text-xl font-extrabold text-[#0B1F3A]">
          Your Driver Profile
        </h1>
        <p className="mt-2 text-xs text-slate-500 leading-relaxed">
          Sign in to track your submitted road hazard reports, verification contributions, and synced alert preferences.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('auth')}
          className="mt-5 inline-flex items-center gap-2 rounded-xl bg-orange-500 px-5 py-3 text-xs font-extrabold text-white shadow hover:bg-orange-600"
        >
          <LogIn className="h-4 w-4" />
          Sign In / Create Account
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="rounded-3xl bg-gradient-to-br from-[#0B1F3A] to-[#193A66] p-6 text-white shadow-xl flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-orange-500 font-display text-2xl font-extrabold text-white shadow-lg">
            {user.name[0]?.toUpperCase() || 'D'}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-display text-xl font-extrabold">{user.name}</h1>
              <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-orange-300">
                {user.role}
              </span>
            </div>
            <p className="text-xs text-slate-300">{user.email}</p>
            <p className="mt-0.5 text-[11px] text-slate-400">
              Member since {new Date(user.created_at).toLocaleDateString()}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {user.role === 'admin' && (
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-orange-500 px-3.5 py-2 text-xs font-bold text-white hover:bg-orange-600"
            >
              <Building2 className="h-4 w-4" />
              Admin Dashboard
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              logout();
              onNavigate('home');
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-bold text-white hover:bg-white/20"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <span className="text-[11px] font-semibold text-slate-500">Reports Submitted</span>
          <p className="mt-1 font-display text-2xl font-extrabold text-[#0B1F3A]">
            {profile?.stats.reportsCount ?? 0}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <span className="text-[11px] font-semibold text-slate-500">Verified Reports</span>
          <p className="mt-1 font-display text-2xl font-extrabold text-emerald-600">
            {profile?.stats.verifiedReportsCount ?? 0}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <span className="text-[11px] font-semibold text-slate-500">Resolved</span>
          <p className="mt-1 font-display text-2xl font-extrabold text-blue-600">
            {profile?.stats.resolvedReportsCount ?? 0}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <span className="text-[11px] font-semibold text-slate-500">Verifications Cast</span>
          <p className="mt-1 font-display text-2xl font-extrabold text-orange-600">
            {profile?.stats.verificationsCount ?? 0}
          </p>
        </div>
      </div>

      {/* Privacy & Location Consent */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1 max-w-xl">
          <h2 className="flex items-center gap-2 font-display text-sm font-extrabold text-[#0B1F3A]">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            Privacy &amp; Location Consent
          </h2>
          <p className="text-xs text-slate-500">
            SpeedBump Map never tracks your location continuously without your explicit opt-in. Your email address is never exposed on public hazard reports.
          </p>
        </div>
        <button
          type="button"
          onClick={gpsTracking ? stopGpsTracking : startGpsTracking}
          className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
            gpsTracking
              ? 'bg-emerald-600 text-white hover:bg-emerald-700'
              : 'border border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100'
          }`}
        >
          {gpsTracking ? 'Pause Continuous GPS' : 'Enable GPS Alerts'}
        </button>
      </div>

      {/* Optional Remote Backend Sync (useful for Android APK) */}
      <form
        onSubmit={handleSaveServerUrl}
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-2.5"
      >
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 font-display text-sm font-extrabold text-[#0B1F3A]">
            <Server className="h-4 w-4 text-orange-500" />
            Backend Server Sync URL
          </h2>
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
            {dbEngine === 'android-local-offline' ? 'Offline Mode' : 'Connected'}
          </span>
        </div>
        <p className="text-xs text-slate-500">
          Leave blank on web. On the Android APK, enter your deployed API URL (e.g.{' '}
          <span className="font-mono">https://api.yourdomain.com</span>) to sync live reports.
        </p>
        <div className="flex gap-2">
          <input
            type="url"
            value={serverUrl}
            onChange={(e) => setServerUrl(e.target.value)}
            placeholder="https://your-server.example.com"
            className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-mono focus:border-orange-500 focus:bg-white focus:outline-none"
          />
          <button
            type="submit"
            className="rounded-xl bg-[#0B1F3A] px-4 py-2 text-xs font-bold text-white hover:bg-[#193A66]"
          >
            {serverSaved ? 'Saved!' : 'Save'}
          </button>
        </div>
      </form>

      {/* Reporting History */}
      <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-extrabold text-[#0B1F3A]">
            Your Reporting History
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('report')}
            className="text-xs font-bold text-orange-600 hover:underline"
          >
            + New Report
          </button>
        </div>

        {!profile || profile.recentReports.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center">
            <MapPin className="mx-auto h-6 w-6 text-slate-400" />
            <p className="mt-2 text-sm font-bold text-slate-700">No reports submitted yet</p>
            <p className="mt-1 text-xs text-slate-500">
              Help fellow drivers by reporting a pothole or unmarked speed bump.
            </p>
          </div>
        ) : (
          <div className="mt-4 divide-y divide-slate-100">
            {profile.recentReports.map((h) => (
              <button
                key={h.hazard_id}
                type="button"
                onClick={() => onSelectHazard(h.hazard_id)}
                className="flex w-full flex-wrap items-center justify-between gap-3 py-3 text-left hover:bg-slate-50 px-2 rounded-xl transition"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <HazardTypeChip type={h.hazard_type} compact />
                    <SeverityBadge severity={h.severity} />
                    <StatusBadge status={h.verification_status} />
                    {h.is_demo && <DemoBadge />}
                  </div>
                  <p className="text-xs text-slate-600 line-clamp-1">
                    {h.description || 'Community road hazard report'}
                  </p>
                </div>
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                  <span>{formatRelativeTime(h.created_at)}</span>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
