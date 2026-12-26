import type { HazardType } from '../types';

export interface SensorSample {
  t: number;
  az: number; // gravity-removed vertical / magnitude delta (m/s^2)
  gx: number; // deg/s
  gy: number;
  gz: number;
}

export interface DetectedImpact {
  peakAccel: number;
  confidence: number;
  suggestedType: HazardType;
  samples: number[];
  gyroPeak: number;
  gyroData: { alpha: number; beta: number; gamma: number };
  timestamp: number;
  filteredReason?: string;
}

/**
 * Classifies a window of filtered accelerometer + gyroscope readings into a candidate
 * road impact event while rejecting ordinary phone handling (high gyro rotation without
 * a sharp road-impact signature).
 */
export function evaluateImpactWindow(window: SensorSample[]): DetectedImpact | null {
  if (window.length < 4) return null;

  let peakPos = 0;
  let peakNeg = 0;
  let peakGyro = 0;
  let sumAbs = 0;
  const latest = window[window.length - 1];

  for (const s of window) {
    if (s.az > peakPos) peakPos = s.az;
    if (s.az < peakNeg) peakNeg = s.az;
    const gMag = Math.hypot(s.gx, s.gy, s.gz);
    if (gMag > peakGyro) peakGyro = gMag;
    sumAbs += Math.abs(s.az);
  }

  const peakAccel = Math.max(peakPos, Math.abs(peakNeg));
  const avgAbs = sumAbs / window.length;

  // Threshold below which vibrations are normal road texture / engine idle
  if (peakAccel < 3.4) return null;

  // Reject likely phone pickup/drop/rotation when gyro rotation rate spikes dramatically
  const likelyPhoneHandling = peakGyro > 95 && avgAbs > 2.2;
  if (likelyPhoneHandling) {
    return null;
  }

  // Classify pattern:
  // Sharp negative drop followed by rebound -> pothole
  // Smooth positive crest -> unmarked speed bump
  // Sustained oscillating variance -> uneven surface / damaged road
  let suggestedType: HazardType = 'speed_bump';
  if (Math.abs(peakNeg) >= 3.8 && peakPos >= 2.2) {
    suggestedType = 'pothole';
  } else if (avgAbs >= 2.4 && window.filter((w) => Math.abs(w.az) > 2.0).length >= 5) {
    suggestedType = 'damaged_road';
  } else if (peakAccel < 5.0 && avgAbs >= 1.6) {
    suggestedType = 'uneven_surface';
  }

  // Confidence heuristic combining peak intensity, signal-to-noise ratio, and gyro stability
  const intensityScore = Math.min(1, (peakAccel - 2.5) / 8.5);
  const stabilityBonus = peakGyro < 25 ? 0.18 : peakGyro < 55 ? 0.08 : -0.15;
  const confidence = Number(
    Math.max(0.28, Math.min(0.92, 0.35 + intensityScore * 0.45 + stabilityBonus)).toFixed(2),
  );

  return {
    peakAccel: Number(peakAccel.toFixed(2)),
    confidence,
    suggestedType,
    samples: window.slice(-16).map((s) => Number(s.az.toFixed(2))),
    gyroPeak: Number(peakGyro.toFixed(1)),
    gyroData: {
      alpha: Number(latest.gz.toFixed(2)),
      beta: Number(latest.gx.toFixed(2)),
      gamma: Number(latest.gy.toFixed(2)),
    },
    timestamp: Date.now(),
  };
}

export function isDeviceMotionSupported(): boolean {
  return typeof window !== 'undefined' && 'DeviceMotionEvent' in window;
}

export async function requestMotionPermission(): Promise<'granted' | 'denied' | 'unsupported'> {
  if (!isDeviceMotionSupported()) return 'unsupported';
  const dme = window.DeviceMotionEvent as unknown as {
    requestPermission?: () => Promise<'granted' | 'denied'>;
  };
  if (typeof dme.requestPermission === 'function') {
    try {
      return await dme.requestPermission();
    } catch {
      return 'denied';
    }
  }
  return 'granted';
}
