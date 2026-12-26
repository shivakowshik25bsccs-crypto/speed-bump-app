import React, { useEffect, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Cpu,
  Navigation,
  Trash2,
  Volume2,
  XCircle,
} from 'lucide-react';
import { api } from '../api';
import { HazardTypeChip, SeverityBadge } from '../components/HazardBadge';
import { useAuth } from '../context/AuthContext';
import { useLiveSafety } from '../context/LiveSafetyContext';
import type { AppScreen, NotificationPrefs, SensorEvent, Severity } from '../types';
import { formatDistance, formatRelativeTime } from '../utils/geo';

interface NotificationsScreenProps {
  onSelectHazard: (hazardId: string) => void;
  onNavigate: (screen: AppScreen) => void;
}

export const NotificationsScreen: React.FC<NotificationsScreenProps> = ({
  onSelectHazard,
  onNavigate,
}) => {
  const { user } = useAuth();
  const {
    alerts,
    clearAlerts,
    prefs,
    savePrefs,
    gpsTracking,
    startGpsTracking,
    stopGpsTracking,
    speakAlert,
    refreshHazards,
  } = useLiveSafety();

  const [draft, setDraft] = useState<NotificationPrefs>(prefs);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [sensorEvents, setSensorEvents] = useState<SensorEvent[]>([]);
  const [busyEventId, setBusyEventId] = useState<string | null>(null);

  useEffect(() => {
    setDraft(prefs);
  }, [prefs]);

  const loadSensorQueue = () => {
    void api
      .listSensorEvents('pending_review')
      .then((res) => setSensorEvents(res.events))
      .catch(() => {});
  };

  useEffect(() => {
    loadSensorQueue();
  }, []);

  const handleSavePrefs = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    try {
      await savePrefs(draft);
      setSavedMsg('Notification preferences saved.');
    } finally {
      setSaving(false);
    }
  };

  const handlePromote = async (eventId: string) => {
    if (!user) {
      onNavigate('auth');
      return;
    }
    setBusyEventId(eventId);
    try {
      await api.promoteSensorEvent(eventId);
      await refreshHazards();
      loadSensorQueue();
    } finally {
      setBusyEventId(null);
    }
  };

  const handleDismiss = async (eventId: string) => {
    if (!user) {
      onNavigate('auth');
      return;
    }
    setBusyEventId(eventId);
    try {
      await api.dismissSensorEvent(eventId);
      loadSensorQueue();
    } finally {
      setBusyEventId(null);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Alert Feed + Pending Sensor Detections */}
      <div className="lg:col-span-7 space-y-5">
        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-500 text-white">
                <Bell className="h-5 w-5" />
              </div>
              <div>
                <h1 className="font-display text-lg font-extrabold text-[#0B1F3A]">
                  Approaching Hazard Alerts
                </h1>
                <p className="text-xs text-slate-500">
                  Duplicate alerts are suppressed for {prefs.cooldownSeconds}s per hazard.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={gpsTracking ? stopGpsTracking : startGpsTracking}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold ${
                  gpsTracking
                    ? 'bg-emerald-600 text-white'
                    : 'bg-[#0B1F3A] text-white'
                }`}
              >
                <Navigation className="h-3.5 w-3.5" />
                {gpsTracking ? 'GPS Live' : 'Start GPS'}
              </button>
              {alerts.length > 0 && (
                <button
                  type="button"
                  onClick={clearAlerts}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Clear
                </button>
              )}
            </div>
          </div>

          <div className="mt-4 space-y-2.5">
            {alerts.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center">
                <p className="text-sm font-bold text-slate-700">No approaching alerts yet</p>
                <p className="mt-1 text-xs text-slate-500">
                  Enable GPS Alerts (or use “Simulate Drive” on the Home screen) to trigger proximity warnings.
                </p>
              </div>
            ) : (
              alerts.map((a) => (
                <div
                  key={a.id}
                  className="flex items-start justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <HazardTypeChip type={a.hazard_type} compact />
                      <SeverityBadge severity={a.severity} />
                      <span className="text-xs font-extrabold text-[#0B1F3A]">
                        {formatDistance(a.distanceMeters)} ahead
                      </span>
                    </div>
                    <p className="text-xs text-slate-600">{a.message}</p>
                    <p className="text-[11px] text-slate-400">
                      {formatRelativeTime(a.timestamp)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => speakAlert(a.message)}
                      title="Play voice alert"
                      className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-orange-50 hover:text-orange-600"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectHazard(a.hazard_id)}
                      className="rounded-lg bg-[#0B1F3A] px-2.5 py-2 text-[11px] font-bold text-white hover:bg-[#193A66]"
                    >
                      View
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Sensor Events Validation Queue */}
        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0B1F3A] text-orange-400">
              <Cpu className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-display text-base font-extrabold text-[#0B1F3A]">
                Sensor Events Awaiting Validation ({sensorEvents.length})
              </h2>
              <p className="text-xs text-slate-500">
                Candidate impacts detected by smartphone sensors — never auto-confirmed without review.
              </p>
            </div>
          </div>

          <div className="mt-4 space-y-2.5">
            {sensorEvents.length === 0 ? (
              <p className="rounded-xl bg-slate-50 p-4 text-xs text-slate-500">
                All sensor detections have been reviewed.
              </p>
            ) : (
              sensorEvents.map((ev) => (
                <div
                  key={ev.event_id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-xs"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <HazardTypeChip type={ev.suggested_type} compact />
                      <span className="font-bold text-[#0B1F3A]">
                        Peak {ev.peak_accel.toFixed(1)} m/s²
                      </span>
                      <span className="text-slate-500">
                        {Math.round(ev.detection_confidence * 100)}% conf.
                      </span>
                    </div>
                    <p className="mt-1 font-mono text-[11px] text-slate-500">
                      {ev.latitude.toFixed(5)}, {ev.longitude.toFixed(5)} ·{' '}
                      {formatRelativeTime(ev.created_at)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busyEventId === ev.event_id}
                      onClick={() => void handlePromote(ev.event_id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Promote Report
                    </button>
                    <button
                      type="button"
                      disabled={busyEventId === ev.event_id}
                      onClick={() => void handleDismiss(ev.event_id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-50"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Dismiss
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Preferences Panel */}
      <form
        onSubmit={handleSavePrefs}
        className="lg:col-span-5 h-fit rounded-3xl border border-slate-200 bg-white p-6 shadow-sm space-y-5"
      >
        <div>
          <h2 className="font-display text-base font-extrabold text-[#0B1F3A]">
            Driver Alert Preferences
          </h2>
          <p className="text-xs text-slate-500">
            Control warning distance, voice readouts, and alert cooldown.
          </p>
        </div>

        <label className="flex items-center justify-between rounded-2xl border border-slate-200 bg-slate-50 p-3.5 cursor-pointer">
          <div>
            <span className="block text-xs font-extrabold text-[#0B1F3A]">
              Enable Proximity Warnings
            </span>
            <span className="text-[11px] text-slate-500">
              Show visual alert banner when approaching hazards
            </span>
          </div>
          <input
            type="checkbox"
            checked={draft.enabled}
            onChange={(e) => setDraft({ ...draft, enabled: e.target.checked })}
            className="h-5 w-5 accent-orange-500"
          />
        </label>

        <label className="flex items-center justify-between rounded-2xl border border-slate-200 bg-slate-50 p-3.5 cursor-pointer">
          <div>
            <span className="block text-xs font-extrabold text-[#0B1F3A]">
              Voice Alerts (Text-to-Speech)
            </span>
            <span className="text-[11px] text-slate-500">
              Spoken hands-free warning before reaching hazard
            </span>
          </div>
          <input
            type="checkbox"
            checked={draft.voiceAlerts}
            onChange={(e) => setDraft({ ...draft, voiceAlerts: e.target.checked })}
            className="h-5 w-5 accent-orange-500"
          />
        </label>

        <div>
          <div className="flex justify-between text-xs font-bold text-slate-700">
            <span>Alert Distance Radius</span>
            <span className="text-orange-600">{draft.alertRadiusMeters} m</span>
          </div>
          <input
            type="range"
            min={50}
            max={1000}
            step={25}
            value={draft.alertRadiusMeters}
            onChange={(e) =>
              setDraft({ ...draft, alertRadiusMeters: Number(e.target.value) })
            }
            className="mt-2 w-full accent-orange-500"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700">
            Minimum Severity to Alert
          </label>
          <select
            value={draft.minSeverity}
            onChange={(e) =>
              setDraft({ ...draft, minSeverity: e.target.value as Severity })
            }
            className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-semibold"
          >
            <option value="Low">Low, Medium &amp; High</option>
            <option value="Medium">Medium &amp; High only</option>
            <option value="High">High risk only</option>
          </select>
        </div>

        <div>
          <div className="flex justify-between text-xs font-bold text-slate-700">
            <span>Repeat Alert Cooldown</span>
            <span className="text-orange-600">{draft.cooldownSeconds} sec</span>
          </div>
          <input
            type="range"
            min={15}
            max={300}
            step={15}
            value={draft.cooldownSeconds}
            onChange={(e) =>
              setDraft({ ...draft, cooldownSeconds: Number(e.target.value) })
            }
            className="mt-2 w-full accent-orange-500"
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="w-full rounded-xl bg-[#0B1F3A] py-3 text-xs font-extrabold text-white hover:bg-[#193A66] transition disabled:opacity-60"
        >
          {saving ? 'Saving…' : user ? 'Save Preferences to Account' : 'Apply Preferences'}
        </button>

        {savedMsg && (
          <p className="text-center text-xs font-bold text-emerald-600">{savedMsg}</p>
        )}

        <button
          type="button"
          onClick={() =>
            speakAlert('Test alert. High risk pothole 180 meters ahead. Slow down.')
          }
          className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <Volume2 className="h-4 w-4 text-orange-500" />
          Test Voice Alert
        </button>
      </form>
    </div>
  );
};
