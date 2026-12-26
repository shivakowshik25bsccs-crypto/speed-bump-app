import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  MapPin,
  ShieldAlert,
  ShieldCheck,
  ThumbsUp,
  User,
  Wrench,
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
import { useLiveSafety } from '../context/LiveSafetyContext';
import type { AppScreen, Hazard, VerificationItem, VerificationVote } from '../types';
import { formatDistance, formatRelativeTime } from '../utils/geo';

interface HazardDetailScreenProps {
  hazardId: string;
  onBack: () => void;
  onSelectHazard: (hazardId: string) => void;
  onNavigate: (screen: AppScreen) => void;
}

export const HazardDetailScreen: React.FC<HazardDetailScreenProps> = ({
  hazardId,
  onBack,
  onSelectHazard,
  onNavigate,
}) => {
  const { user } = useAuth();
  const { userLocation, refreshHazards } = useLiveSafety();

  const [hazard, setHazard] = useState<Hazard | null>(null);
  const [verifications, setVerifications] = useState<VerificationItem[]>([]);
  const [nearby, setNearby] = useState<Hazard[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [comment, setComment] = useState('');
  const [voting, setVoting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setFeedback(null);
    api
      .getHazardDetail(hazardId)
      .then((res) => {
        if (!active) return;
        setHazard(res.hazard);
        setVerifications(res.verifications);
        setNearby(res.nearbyHazards);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load hazard details.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [hazardId]);

  const castVote = async (vote: VerificationVote) => {
    if (!user) {
      onNavigate('auth');
      return;
    }
    setVoting(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await api.verifyHazard(hazardId, {
        verification_status: vote,
        comment: comment.trim(),
      });
      setHazard(res.hazard);
      setVerifications(res.verifications);
      setComment('');
      setFeedback(
        vote === 'Confirmed'
          ? 'Thank you! Your confirmation boosted this report’s confidence.'
          : vote === 'Repaired'
            ? 'Repair report recorded. Two independent votes mark it Resolved.'
            : 'Dispute note recorded for moderation review.',
      );
      void refreshHazards();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit verification.');
    } finally {
      setVoting(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-10 w-32 animate-pulse rounded-xl bg-slate-200" />
        <div className="h-64 animate-pulse rounded-3xl bg-white border border-slate-200" />
      </div>
    );
  }

  if (error && !hazard) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0B1F3A] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" /> Back
        </button>
        <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
          {error}
        </div>
      </div>
    );
  }

  if (!hazard) return null;

  const confPct = Math.round(hazard.confidence_score * 100);

  return (
    <div className="space-y-5">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-[#0B1F3A] hover:bg-slate-50 shadow-sm"
      >
        <ArrowLeft className="h-4 w-4" /> Back to hazards
      </button>

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left Details Column */}
        <div className="lg:col-span-7 space-y-5">
          <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
            {hazard.image_url && (
              <img
                src={hazard.image_url}
                alt="Reported road hazard"
                className="h-60 w-full object-cover bg-slate-100"
              />
            )}
            <div className="p-6 space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <HazardTypeChip type={hazard.hazard_type} />
                <SeverityBadge severity={hazard.severity} />
                <StatusBadge status={hazard.verification_status} />
                {hazard.is_demo && <DemoBadge />}
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 capitalize">
                  Source: {hazard.source}
                </span>
              </div>

              <p className="text-sm text-slate-700 leading-relaxed">
                {hazard.description || 'No description provided by the reporter.'}
              </p>

              <div className="grid grid-cols-2 gap-3 rounded-2xl bg-slate-50 p-4 text-xs sm:grid-cols-3">
                <div>
                  <span className="flex items-center gap-1 text-slate-400 font-semibold">
                    <MapPin className="h-3.5 w-3.5" /> Coordinates
                  </span>
                  <span className="mt-0.5 block font-mono font-bold text-[#0B1F3A]">
                    {hazard.latitude.toFixed(5)}, {hazard.longitude.toFixed(5)}
                  </span>
                </div>
                <div>
                  <span className="flex items-center gap-1 text-slate-400 font-semibold">
                    <User className="h-3.5 w-3.5" /> Reporter
                  </span>
                  <span className="mt-0.5 block font-bold text-[#0B1F3A]">
                    {hazard.reporter_label}
                  </span>
                </div>
                <div>
                  <span className="flex items-center gap-1 text-slate-400 font-semibold">
                    <Calendar className="h-3.5 w-3.5" /> Reported
                  </span>
                  <span className="mt-0.5 block font-bold text-[#0B1F3A]">
                    {formatRelativeTime(hazard.created_at)}
                  </span>
                </div>
              </div>

              {/* Confidence Meter */}
              <div>
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-slate-600">Community Confidence Score</span>
                  <span
                    className={
                      confPct >= 75
                        ? 'text-emerald-600'
                        : confPct >= 50
                          ? 'text-orange-600'
                          : 'text-slate-600'
                    }
                  >
                    {confPct}%
                  </span>
                </div>
                <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      confPct >= 75
                        ? 'bg-emerald-500'
                        : confPct >= 50
                          ? 'bg-orange-500'
                          : 'bg-amber-500'
                    }`}
                    style={{ width: `${confPct}%` }}
                  />
                </div>
                <div className="mt-2 flex flex-wrap gap-4 text-[11px] font-semibold text-slate-500">
                  <span>{hazard.confirmations} Confirmed</span>
                  <span>{hazard.repaired_votes} Repaired votes</span>
                  <span>{hazard.disputed_votes} Disputed</span>
                </div>
              </div>
            </div>
          </div>

          {/* Community Verification Actions */}
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
            <h2 className="font-display text-base font-extrabold text-[#0B1F3A]">
              Community Verification
            </h2>
            <p className="text-xs text-slate-500">
              Help drivers stay safe: confirm if this hazard is still active, or report that municipal crews have repaired it. Two independent confirmations upgrade status to Verified.
            </p>

            <input
              type="text"
              value={comment}
              maxLength={300}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Optional note (e.g., 'Still deep in left lane' or 'Patched this morning')"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs focus:border-orange-500 focus:bg-white focus:outline-none"
            />

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <button
                type="button"
                disabled={voting}
                onClick={() => void castVote('Confirmed')}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-xs font-extrabold text-white shadow hover:bg-emerald-700 transition disabled:opacity-60"
              >
                <ThumbsUp className="h-4 w-4" />
                Still Exists
              </button>
              <button
                type="button"
                disabled={voting}
                onClick={() => void castVote('Repaired')}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-xs font-extrabold text-white shadow hover:bg-blue-700 transition disabled:opacity-60"
              >
                <Wrench className="h-4 w-4" />
                Mark Repaired
              </button>
              <button
                type="button"
                disabled={voting}
                onClick={() => void castVote('Disputed')}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-xs font-extrabold text-slate-700 hover:bg-slate-50 transition disabled:opacity-60"
              >
                <ShieldAlert className="h-4 w-4" />
                Not Found
              </button>
            </div>

            {feedback && (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-700">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{feedback}</span>
              </div>
            )}
            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
                {error}
              </div>
            )}
          </div>

          {/* Verification History */}
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <h3 className="font-display text-sm font-extrabold text-[#0B1F3A]">
              Verification Timeline ({verifications.length})
            </h3>
            {verifications.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">
                No community verification votes yet. Be the first driver to confirm!
              </p>
            ) : (
              <div className="mt-3 space-y-2.5">
                {verifications.map((v) => (
                  <div
                    key={v.verification_id}
                    className="flex items-start justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-[#0B1F3A]">{v.voter_label}</span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            v.verification_status === 'Confirmed'
                              ? 'bg-emerald-100 text-emerald-700'
                              : v.verification_status === 'Repaired'
                                ? 'bg-blue-100 text-blue-700'
                                : 'bg-slate-200 text-slate-700'
                          }`}
                        >
                          {v.verification_status}
                        </span>
                      </div>
                      {v.comment && (
                        <p className="mt-1 text-slate-600">{v.comment}</p>
                      )}
                    </div>
                    <span className="shrink-0 text-[11px] text-slate-400">
                      {formatRelativeTime(v.created_at)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Map & Nearby Column */}
        <div className="lg:col-span-5 space-y-4">
          <HazardMap
            hazards={[hazard, ...nearby]}
            userLocation={userLocation}
            selectedHazardId={hazard.hazard_id}
            onSelectHazard={onSelectHazard}
            showSearch={false}
            heightClass="h-80"
            initialZoom={16}
          />

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h3 className="flex items-center gap-1.5 font-display text-sm font-extrabold text-[#0B1F3A]">
              <ShieldCheck className="h-4 w-4 text-orange-500" />
              Nearby Reports (within 300 m)
            </h3>
            {nearby.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">
                No other reports within 300 meters.
              </p>
            ) : (
              <div className="mt-2.5 space-y-2">
                {nearby.map((n) => (
                  <button
                    key={n.hazard_id}
                    type="button"
                    onClick={() => onSelectHazard(n.hazard_id)}
                    className="flex w-full items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-left hover:bg-orange-50 transition"
                  >
                    <div className="flex items-center gap-2">
                      <HazardTypeChip type={n.hazard_type} compact />
                      {n.is_demo && <DemoBadge />}
                    </div>
                    <span className="text-xs font-bold text-[#0B1F3A]">
                      {formatDistance(n.distance_meters)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
