import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Cpu,
  Navigation,
  ShieldAlert,
  Smartphone,
  Sparkles,
  Square,
} from 'lucide-react';
import { api } from '../api';
import { useLiveSafety } from '../context/LiveSafetyContext';
import { HAZARD_META } from '../types';
import { DEFAULT_CENTER } from '../utils/geo';
import {
  evaluateImpactWindow,
  isDeviceMotionSupported,
  requestMotionPermission,
  type DetectedImpact,
  type SensorSample,
} from '../utils/sensorEngine';

interface SensorMonitorProps {
  onOpenManualReport: () => void;
  onEventQueued?: () => void;
}

export const SensorMonitor: React.FC<SensorMonitorProps> = ({
  onOpenManualReport,
  onEventQueued,
}) => {
  const { userLocation, requestSingleLocation } = useLiveSafety();
  const [monitoring, setMonitoring] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string>(
    'Explicit consent required before accessing motion sensors.',
  );
  const [sensorUnavailable, setSensorUnavailable] = useState(false);
  const [wave, setWave] = useState<number[]>(() => Array(28).fill(0));
  const [lastGyro, setLastGyro] = useState<number>(0);
  const [lastPeak, setLastPeak] = useState<number>(0);
  const [lastDetection, setLastDetection] = useState<DetectedImpact | null>(null);
  const [submitNote, setSubmitNote] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const windowRef = useRef<SensorSample[]>([]);
  const lastEmitRef = useRef<number>(0);
  const gravityRef = useRef<number>(9.81);

  const submitImpact = async (impact: DetectedImpact, isSimulated = false) => {
    setLastDetection(impact);
    setSubmitting(true);
    setSubmitNote(null);

    try {
      let loc = userLocation;
      if (!loc && !isSimulated) {
        loc = await requestSingleLocation();
      }
      const coords = loc ?? DEFAULT_CENTER;

      const res = await api.submitSensorEvent({
        latitude: coords.lat + (isSimulated ? (Math.random() - 0.5) * 0.002 : 0),
        longitude: coords.lng + (isSimulated ? (Math.random() - 0.5) * 0.002 : 0),
        peak_accel: impact.peakAccel,
        detection_confidence: impact.confidence,
        suggested_type: impact.suggestedType,
        acceleration_data: {
          samples: impact.samples,
          simulated: isSimulated,
          unit: 'm/s2',
        },
        gyroscope_data: {
          ...impact.gyroData,
          peakMag: impact.gyroPeak,
        },
      });

      if (res.accepted) {
        setSubmitNote(
          `Queued for validation (${res.validationRecommendation?.replace(/_/g, ' ')}). Not auto-confirmed as a pothole.`,
        );
        onEventQueued?.();
      } else {
        setSubmitNote(res.reason || 'Filtered out as road noise.');
      }
    } catch (err) {
      setSubmitNote(
        err instanceof Error ? err.message : 'Unable to upload sensor event.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  useEffect(() => {
    if (!monitoring) return;

    const handleMotion = (event: DeviceMotionEvent) => {
      const lin = event.acceleration;
      const withG = event.accelerationIncludingGravity;
      let vertical = 0;

      if (lin && lin.z !== null && lin.z !== undefined) {
        vertical = lin.z;
      } else if (withG && withG.z !== null && withG.z !== undefined) {
        const mag = Math.hypot(withG.x ?? 0, withG.y ?? 0, withG.z ?? 0);
        // Low-pass filter to estimate gravity baseline
        gravityRef.current = gravityRef.current * 0.85 + mag * 0.15;
        vertical = mag - gravityRef.current;
      } else {
        return;
      }

      const gx = event.rotationRate?.beta ?? 0;
      const gy = event.rotationRate?.gamma ?? 0;
      const gz = event.rotationRate?.alpha ?? 0;
      const gyroMag = Math.hypot(gx, gy, gz);

      setLastGyro(Number(gyroMag.toFixed(1)));
      setLastPeak((prev) => Math.max(Math.abs(vertical), prev * 0.94));
      setWave((prev) => [...prev.slice(1), Math.max(-10, Math.min(10, vertical))]);

      const now = Date.now();
      windowRef.current.push({ t: now, az: vertical, gx, gy, gz });
      if (windowRef.current.length > 24) {
        windowRef.current.shift();
      }

      if (now - lastEmitRef.current > 3500) {
        const impact = evaluateImpactWindow(windowRef.current);
        if (impact) {
          lastEmitRef.current = now;
          void submitImpact(impact, false);
        }
      }
    };

    window.addEventListener('devicemotion', handleMotion);
    return () => {
      window.removeEventListener('devicemotion', handleMotion);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [monitoring]);

  const handleToggle = async () => {
    if (monitoring) {
      setMonitoring(false);
      setStatusMessage('Sensor monitoring paused.');
      return;
    }

    if (!isDeviceMotionSupported()) {
      setSensorUnavailable(true);
      setStatusMessage(
        'Accelerometer/Gyroscope API unavailable on this device. Use manual reporting or run a test bump simulation.',
      );
      return;
    }

    const perm = await requestMotionPermission();
    if (perm === 'denied') {
      setSensorUnavailable(true);
      setStatusMessage('Motion sensor permission denied. Manual reporting remains active.');
      return;
    }
    if (perm === 'unsupported') {
      setSensorUnavailable(true);
      setStatusMessage('Browser does not expose motion sensors. Use manual fallback below.');
      return;
    }

    setSensorUnavailable(false);
    windowRef.current = [];
    setMonitoring(true);
    setStatusMessage('Listening to accelerometer + gyroscope (gyro noise filtering active).');
  };

  const handleSimulateImpact = async (kind: 'pothole' | 'speed_bump' | 'phone_drop') => {
    const sampleWindow: SensorSample[] =
      kind === 'pothole'
        ? [0.2, 0.4, -5.8, -4.2, 4.9, 1.8, -0.7, 0.1].map((az, i) => ({
            t: Date.now() + i * 20,
            az,
            gx: 8,
            gy: 6,
            gz: 4,
          }))
        : kind === 'speed_bump'
          ? [0.1, 1.5, 4.6, 5.2, 2.8, -2.2, 0.3, 0.1].map((az, i) => ({
              t: Date.now() + i * 20,
              az,
              gx: 5,
              gy: 4,
              gz: 3,
            }))
          : [0.4, 7.1, -6.9, 5.5, -4.8, 3.2, 1.4, -2.1].map((az, i) => ({
              t: Date.now() + i * 20,
              az,
              gx: 110,
              gy: 95,
              gz: 75,
            }));

    setWave((prev) => [
      ...prev.slice(sampleWindow.length),
      ...sampleWindow.map((s) => s.az),
    ]);
    const impact = evaluateImpactWindow(sampleWindow);
    if (!impact) {
      setLastDetection(null);
      setSubmitNote(
        'Rejected by gyroscope filter: high rotational motion matched ordinary phone handling, not a road hazard.',
      );
      return;
    }
    setLastPeak(impact.peakAccel);
    setLastGyro(impact.gyroPeak);
    await submitImpact(impact, true);
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0B1F3A] text-orange-400">
              <Cpu className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display text-base font-bold text-[#0B1F3A]">
                Automatic Bump Detection
              </h3>
              <p className="text-xs text-slate-500">
                Accelerometer + gyroscope filtering · validation queue
              </p>
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={handleToggle}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold shadow-sm transition ${
            monitoring
              ? 'bg-red-600 text-white hover:bg-red-700'
              : 'bg-orange-500 text-white hover:bg-orange-600'
          }`}
        >
          {monitoring ? (
            <>
              <Square className="h-3.5 w-3.5 fill-current" />
              Stop Monitoring
            </>
          ) : (
            <>
              <Activity className="h-3.5 w-3.5" />
              Enable Sensors
            </>
          )}
        </button>
      </div>

      {/* Live Waveform */}
      <div className="mt-4 rounded-xl border border-slate-200 bg-slate-950 p-3">
        <div className="flex items-center justify-between text-[11px] font-semibold text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <span
              className={`h-2 w-2 rounded-full ${
                monitoring ? 'bg-emerald-400 animate-pulse' : 'bg-slate-600'
              }`}
            />
            Vertical Δ Acceleration (m/s²)
          </span>
          <span>
            Peak: <strong className="text-orange-400">{lastPeak.toFixed(1)}</strong> · Gyro:{' '}
            <strong className="text-sky-400">{lastGyro.toFixed(0)}°/s</strong>
          </span>
        </div>
        <div className="mt-3 flex h-16 items-center gap-1">
          {wave.map((v, idx) => {
            const pct = Math.min(100, Math.max(8, Math.abs(v) * 10));
            const color =
              Math.abs(v) >= 5
                ? 'bg-red-500'
                : Math.abs(v) >= 3.2
                  ? 'bg-orange-400'
                  : 'bg-emerald-400/75';
            return (
              <div
                key={idx}
                className="flex h-full flex-1 items-center justify-center"
              >
                <div
                  className={`w-full rounded-full transition-all duration-150 ${color}`}
                  style={{ height: `${pct}%` }}
                />
              </div>
            );
          })}
        </div>
      </div>

      <p className="mt-3 flex items-start gap-2 text-xs text-slate-600">
        {sensorUnavailable ? (
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
        ) : (
          <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-[#0B1F3A]" />
        )}
        <span>{statusMessage}</span>
      </p>

      {/* Desktop / testing simulator + manual fallback */}
      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
        <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wide text-slate-500">
          <Sparkles className="h-3.5 w-3.5 text-orange-500" />
          Test Signal:
        </span>
        <button
          type="button"
          disabled={submitting}
          onClick={() => void handleSimulateImpact('pothole')}
          className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-100 transition disabled:opacity-50"
        >
          Simulate Pothole
        </button>
        <button
          type="button"
          disabled={submitting}
          onClick={() => void handleSimulateImpact('speed_bump')}
          className="rounded-lg border border-orange-200 bg-orange-50 px-2.5 py-1 text-[11px] font-semibold text-orange-700 hover:bg-orange-100 transition disabled:opacity-50"
        >
          Simulate Bump
        </button>
        <button
          type="button"
          disabled={submitting}
          onClick={() => void handleSimulateImpact('phone_drop')}
          className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 transition disabled:opacity-50"
        >
          Test Noise Filter
        </button>
        <button
          type="button"
          onClick={onOpenManualReport}
          className="ml-auto inline-flex items-center gap-1 rounded-lg bg-[#0B1F3A] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#193A66] transition"
        >
          <Navigation className="h-3 w-3" />
          Manual Fallback
        </button>
      </div>

      {(lastDetection || submitNote) && (
        <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
          {lastDetection && (
            <div className="flex items-center gap-2 font-bold text-[#0B1F3A]">
              <ShieldAlert className="h-4 w-4 text-orange-500" />
              Candidate: {HAZARD_META[lastDetection.suggestedType].label} ·{' '}
              {Math.round(lastDetection.confidence * 100)}% confidence
            </div>
          )}
          {submitNote && (
            <p className="mt-1 flex items-start gap-1.5 text-slate-700">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
              <span>{submitNote}</span>
            </p>
          )}
        </div>
      )}
    </div>
  );
};
