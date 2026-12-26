import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Crosshair,
  Loader2,
  Send,
  X,
} from 'lucide-react';
import { api, ApiError } from '../api';
import { HazardIcon, HazardTypeChip } from '../components/HazardBadge';
import { HazardMap } from '../components/HazardMap';
import { useAuth } from '../context/AuthContext';
import { useLiveSafety } from '../context/LiveSafetyContext';
import {
  HAZARD_META,
  type AppScreen,
  type Hazard,
  type HazardType,
  type Severity,
} from '../types';
import { DEFAULT_CENTER, formatDistance, type GeoPoint } from '../utils/geo';

interface ReportScreenProps {
  onNavigate: (screen: AppScreen) => void;
  onCreated: (hazardId: string) => void;
}

export const ReportScreen: React.FC<ReportScreenProps> = ({
  onNavigate,
  onCreated,
}) => {
  const { user } = useAuth();
  const { userLocation, requestSingleLocation, refreshHazards, hazards } =
    useLiveSafety();

  const [hazardType, setHazardType] = useState<HazardType>('pothole');
  const [severity, setSeverity] = useState<Severity>('Medium');
  const [description, setDescription] = useState('');
  const [coords, setCoords] = useState<GeoPoint>(() => userLocation ?? DEFAULT_CENTER);
  const [locating, setLocating] = useState(false);
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [duplicates, setDuplicates] = useState<Hazard[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (userLocation) {
      setCoords(userLocation);
    }
  }, [userLocation]);

  // Real-time duplicate hazard check near selected coordinates
  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      void api
        .checkDuplicate(coords.lat, coords.lng, hazardType)
        .then((res) => {
          if (active) setDuplicates(res.duplicates);
        })
        .catch(() => {
          if (active) setDuplicates([]);
        });
    }, 350);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [coords.lat, coords.lng, hazardType]);

  const handleUseGps = async () => {
    setLocating(true);
    setError(null);
    const pt = await requestSingleLocation();
    if (pt) {
      setCoords(pt);
    } else {
      setError('Could not read GPS position. Tap the map or adjust coordinates below.');
    }
    setLocating(false);
  };

  const handlePhotoChange = (file: File | null) => {
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    if (!file) {
      setPhoto(null);
      setPhotoPreview(null);
      return;
    }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Only JPEG, PNG, or WebP images are allowed.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Photo must be 5 MB or smaller.');
      return;
    }
    setError(null);
    setPhoto(file);
    setPhotoPreview(URL.createObjectURL(file));
  };

  const submitReport = async (allowDuplicate = false) => {
    if (!user) {
      onNavigate('auth');
      return;
    }
    setSubmitting(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const formData = new FormData();
      formData.append('hazard_type', hazardType);
      formData.append('severity', severity);
      formData.append('latitude', String(coords.lat));
      formData.append('longitude', String(coords.lng));
      formData.append('description', description.trim());
      formData.append('allowDuplicate', String(allowDuplicate));
      if (photo) {
        formData.append('photo', photo);
      }

      const res = await api.createHazard(formData);
      await refreshHazards();
      setSuccessMsg(res.message);
      window.setTimeout(() => onCreated(res.hazard.hazard_id), 650);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        const dupData = err.data as { duplicates?: Hazard[] } | undefined;
        setDuplicates(dupData?.duplicates ?? []);
        setError(err.message);
      } else {
        setError(err instanceof Error ? err.message : 'Unable to submit report.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="rounded-3xl bg-gradient-to-r from-[#0B1F3A] to-[#193A66] p-5 text-white shadow-lg flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl font-extrabold sm:text-2xl">
            Report a Road Hazard
          </h1>
          <p className="mt-1 text-xs text-slate-300">
            Select hazard type, confirm GPS coordinates, and submit in one tap.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleUseGps()}
          disabled={locating}
          className="inline-flex items-center gap-2 rounded-xl bg-orange-500 px-4 py-2.5 text-xs font-bold text-white shadow hover:bg-orange-600 transition disabled:opacity-60"
        >
          {locating ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Crosshair className="h-4 w-4" />
          )}
          Use My GPS
        </button>
      </div>

      {!user && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
          <span>
            <strong>Sign in required:</strong> Create a free account or sign in to submit verified hazard reports.
          </span>
          <button
            type="button"
            onClick={() => onNavigate('auth')}
            className="rounded-xl bg-[#0B1F3A] px-3.5 py-2 font-bold text-white hover:bg-[#193A66]"
          >
            Sign In Now
          </button>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-12">
        <div className="lg:col-span-7 space-y-5">
          {/* Category Picker */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-500">
              1. Hazard Category
            </label>
            <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {(Object.keys(HAZARD_META) as HazardType[]).map((type) => {
                const meta = HAZARD_META[type];
                const selected = hazardType === type;
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setHazardType(type)}
                    className={`flex flex-col items-start rounded-2xl border-2 p-3 text-left transition ${
                      selected
                        ? 'border-orange-500 bg-orange-50/70 shadow-sm'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <span
                      className="flex h-8 w-8 items-center justify-center rounded-xl text-white"
                      style={{ background: meta.color }}
                    >
                      <HazardIcon type={type} className="h-4 w-4" />
                    </span>
                    <span className="mt-2 text-xs font-extrabold text-[#0B1F3A]">
                      {meta.shortLabel}
                    </span>
                    <span className="mt-0.5 text-[10px] leading-snug text-slate-500">
                      {meta.description}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Severity + Description + Photo */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
            <div>
              <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-500">
                2. Severity Level
              </label>
              <div className="mt-2.5 grid grid-cols-3 gap-2">
                {(['Low', 'Medium', 'High'] as Severity[]).map((lvl) => {
                  const active = severity === lvl;
                  const activeStyle =
                    lvl === 'High'
                      ? 'border-red-600 bg-red-600 text-white'
                      : lvl === 'Medium'
                        ? 'border-orange-500 bg-orange-500 text-white'
                        : 'border-[#0B1F3A] bg-[#0B1F3A] text-white';
                  return (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setSeverity(lvl)}
                      className={`rounded-xl border-2 py-2.5 text-xs font-extrabold transition ${
                        active
                          ? activeStyle
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {lvl} Risk
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-500">
                3. Description
              </label>
              <textarea
                rows={3}
                maxLength={600}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe lane position, size, visibility at night, or nearby landmark…"
                className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm focus:border-orange-500 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-500">
                4. Optional Photo (JPEG / PNG / WebP, max 5 MB)
              </label>
              {photoPreview ? (
                <div className="relative mt-2 overflow-hidden rounded-2xl border border-slate-200">
                  <img
                    src={photoPreview}
                    alt="Hazard preview"
                    className="h-44 w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => handlePhotoChange(null)}
                    className="absolute top-2 right-2 rounded-full bg-slate-900/75 p-1.5 text-white hover:bg-slate-900"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <label className="mt-2 flex cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 py-5 text-xs font-bold text-slate-600 hover:border-orange-400 hover:bg-orange-50/40 transition">
                  <Camera className="h-5 w-5 text-orange-500" />
                  <span>Attach or capture hazard photograph</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    capture="environment"
                    className="hidden"
                    onChange={(e) => handlePhotoChange(e.target.files?.[0] ?? null)}
                  />
                </label>
              )}
            </div>
          </div>
        </div>

        {/* Location Picker + Duplicate Alert + Submit */}
        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                GPS Coordinates
              </span>
              <span className="text-[11px] font-mono font-semibold text-slate-600">
                {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)}
              </span>
            </div>

            <HazardMap
              hazards={hazards}
              userLocation={userLocation}
              pickMode
              pickedLocation={coords}
              onPickLocation={(pt) => setCoords(pt)}
              showSearch={false}
              showLegend={false}
              heightClass="h-64"
              initialZoom={15}
            />

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500">
                  Latitude
                </label>
                <input
                  type="number"
                  step="0.00001"
                  value={coords.lat}
                  onChange={(e) =>
                    setCoords((prev) => ({
                      ...prev,
                      lat: Number(e.target.value) || prev.lat,
                    }))
                  }
                  className="mt-0.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500">
                  Longitude
                </label>
                <input
                  type="number"
                  step="0.00001"
                  value={coords.lng}
                  onChange={(e) =>
                    setCoords((prev) => ({
                      ...prev,
                      lng: Number(e.target.value) || prev.lng,
                    }))
                  }
                  className="mt-0.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-mono"
                />
              </div>
            </div>
          </div>

          {duplicates.length > 0 && (
            <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs">
              <div className="flex items-center gap-2 font-extrabold text-amber-900">
                <AlertTriangle className="h-4 w-4 text-amber-600" />
                Possible Duplicate Nearby ({duplicates.length})
              </div>
              <p className="mt-1 text-amber-800">
                A similar report already exists within 35 meters. Consider confirming it instead of creating a duplicate.
              </p>
              <div className="mt-2 space-y-1.5">
                {duplicates.slice(0, 2).map((d) => (
                  <button
                    key={d.hazard_id}
                    type="button"
                    onClick={() => onCreated(d.hazard_id)}
                    className="flex w-full items-center justify-between rounded-xl border border-amber-200 bg-white px-3 py-2 text-left hover:bg-amber-100/50"
                  >
                    <HazardTypeChip type={d.hazard_type} compact />
                    <span className="font-bold text-[#0B1F3A]">
                      {formatDistance(d.distance_meters)} · Confirm →
                    </span>
                  </button>
                ))}
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void submitReport(true)}
                className="mt-2.5 w-full rounded-xl border border-amber-400 bg-white py-2 text-xs font-bold text-amber-900 hover:bg-amber-100 transition"
              >
                Submit as Separate Report Anyway
              </button>
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
              {error}
            </div>
          )}
          {successMsg && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-bold text-emerald-700">
              <CheckCircle2 className="h-4 w-4" />
              {successMsg}
            </div>
          )}

          <button
            type="button"
            disabled={submitting}
            onClick={() => void submitReport(false)}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-orange-500 to-orange-600 py-4 text-sm font-extrabold text-white shadow-xl shadow-orange-500/30 hover:from-orange-600 hover:to-orange-700 active:scale-[0.99] transition disabled:opacity-60"
          >
            {submitting ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <Send className="h-5 w-5" />
            )}
            {submitting ? 'Submitting Report…' : 'One-Tap Submit Hazard Report'}
          </button>

          <p className="text-center text-[11px] text-slate-500">
            Timestamp recorded automatically · Personal email is never shown publicly.
          </p>
        </div>
      </div>
    </div>
  );
};
