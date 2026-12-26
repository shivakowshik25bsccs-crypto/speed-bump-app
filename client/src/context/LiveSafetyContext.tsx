import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { api } from '../api';
import {
  HAZARD_META,
  type DriverAlert,
  type Hazard,
  type HazardStats,
  type NotificationPrefs,
  type Severity,
} from '../types';
import { haversineMeters, type GeoPoint } from '../utils/geo';
import { useAuth } from './AuthContext';

const DEFAULT_PREFS: NotificationPrefs = {
  enabled: true,
  voiceAlerts: true,
  alertRadiusMeters: 250,
  minSeverity: 'Low',
  cooldownSeconds: 90,
};

const SEVERITY_RANK: Record<Severity, number> = {
  Low: 1,
  Medium: 2,
  High: 3,
};

interface LiveSafetyContextValue {
  hazards: Hazard[];
  stats: HazardStats;
  dbEngine: string;
  loadingHazards: boolean;
  hazardsError: string | null;
  includeDemo: boolean;
  setIncludeDemo: (value: boolean) => void;
  refreshHazards: (coordsOverride?: GeoPoint | null) => Promise<void>;

  // Location (explicit consent only)
  userLocation: GeoPoint | null;
  gpsTracking: boolean;
  gpsError: string | null;
  gpsConsentGranted: boolean;
  startGpsTracking: () => void;
  stopGpsTracking: () => void;
  requestSingleLocation: () => Promise<GeoPoint | null>;
  simulateLocation: (point: GeoPoint) => void;

  // Alerts
  prefs: NotificationPrefs;
  savePrefs: (next: NotificationPrefs) => Promise<void>;
  activeAlert: DriverAlert | null;
  alerts: DriverAlert[];
  dismissActiveAlert: () => void;
  clearAlerts: () => void;
  speakAlert: (text: string) => void;
}

const LiveSafetyContext = createContext<LiveSafetyContextValue | null>(null);

export const LiveSafetyProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { user, updatePreferences } = useAuth();
  const [hazards, setHazards] = useState<Hazard[]>([]);
  const [stats, setStats] = useState<HazardStats>({
    total: 0,
    verified: 0,
    pending: 0,
    resolved: 0,
    highSeverity: 0,
    demoCount: 0,
  });
  const [dbEngine, setDbEngine] = useState<string>('loading');
  const [loadingHazards, setLoadingHazards] = useState<boolean>(true);
  const [hazardsError, setHazardsError] = useState<string | null>(null);
  const [includeDemo, setIncludeDemo] = useState<boolean>(true);

  const [userLocation, setUserLocation] = useState<GeoPoint | null>(null);
  const [gpsTracking, setGpsTracking] = useState<boolean>(false);
  const [gpsConsentGranted, setGpsConsentGranted] = useState<boolean>(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const watchIdRef = useRef<number | null>(null);

  const [localPrefs, setLocalPrefs] = useState<NotificationPrefs>(DEFAULT_PREFS);
  const [alerts, setAlerts] = useState<DriverAlert[]>([]);
  const [activeAlert, setActiveAlert] = useState<DriverAlert | null>(null);
  const lastAlertedRef = useRef<Map<string, number>>(new Map());

  const prefs = user?.notification_prefs ?? localPrefs;

  const refreshHazards = useCallback(
    async (coordsOverride?: GeoPoint | null) => {
      setLoadingHazards(true);
      setHazardsError(null);
      const loc = coordsOverride !== undefined ? coordsOverride : userLocation;
      try {
        const res = await api.listHazards({
          lat: loc?.lat,
          lng: loc?.lng,
          includeDemo,
        });
        setHazards(res.hazards);
        setStats(res.stats);
        setDbEngine(res.engine);
      } catch (err) {
        setHazardsError(
          err instanceof Error ? err.message : 'Unable to load road hazard reports.',
        );
      } finally {
        setLoadingHazards(false);
      }
    },
    [includeDemo, userLocation],
  );

  useEffect(() => {
    void refreshHazards();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [includeDemo]);

  // Attach client-side distance whenever userLocation moves without re-fetching every meter
  const hazardsWithDistance = useMemo(() => {
    if (!userLocation) return hazards;
    return hazards
      .map((h) => ({
        ...h,
        distance_meters: Math.round(
          haversineMeters(userLocation.lat, userLocation.lng, h.latitude, h.longitude),
        ),
      }))
      .sort((a, b) => (a.distance_meters ?? 0) - (b.distance_meters ?? 0));
  }, [hazards, userLocation]);

  const speakAlert = useCallback(
    (text: string) => {
      if (!prefs.voiceAlerts) return;
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.rate = 1.05;
        utter.pitch = 1.0;
        window.speechSynthesis.speak(utter);
      } catch {
        // ignore speech synthesis restrictions
      }
    },
    [prefs.voiceAlerts],
  );

  // Check approaching hazards whenever userLocation changes and alerts are enabled
  useEffect(() => {
    if (!userLocation || !prefs.enabled || hazardsWithDistance.length === 0) return;

    const now = Date.now();
    const minRank = SEVERITY_RANK[prefs.minSeverity];
    const cooldownMs = prefs.cooldownSeconds * 1000;

    const candidate = hazardsWithDistance.find((h) => {
      if (h.verification_status === 'Resolved') return false;
      if (SEVERITY_RANK[h.severity] < minRank) return false;
      const dist = h.distance_meters ?? Infinity;
      if (dist > prefs.alertRadiusMeters) return false;
      const last = lastAlertedRef.current.get(h.hazard_id) ?? 0;
      return now - last > cooldownMs;
    });

    if (candidate && candidate.distance_meters !== undefined) {
      lastAlertedRef.current.set(candidate.hazard_id, now);
      const meta = HAZARD_META[candidate.hazard_type];
      const msg = `${candidate.severity} risk ${meta.label.toLowerCase()} ${Math.round(candidate.distance_meters)} meters ahead. Slow down.`;
      const newAlert: DriverAlert = {
        id: `${candidate.hazard_id}-${now}`,
        hazard_id: candidate.hazard_id,
        hazard_type: candidate.hazard_type,
        severity: candidate.severity,
        distanceMeters: candidate.distance_meters,
        message: msg,
        timestamp: new Date().toISOString(),
        isDemo: candidate.is_demo,
      };
      setActiveAlert(newAlert);
      setAlerts((prev) => [newAlert, ...prev].slice(0, 40));
      speakAlert(msg);
    }
  }, [hazardsWithDistance, prefs, speakAlert, userLocation]);

  const stopGpsTracking = useCallback(() => {
    if (watchIdRef.current !== null && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setGpsTracking(false);
  }, []);

  const startGpsTracking = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setGpsError('Geolocation is not supported by this browser or device.');
      return;
    }
    setGpsError(null);
    setGpsConsentGranted(true);
    setGpsTracking(true);

    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
    }

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        setGpsError(null);
        setUserLocation({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          heading: pos.coords.heading,
          speed: pos.coords.speed,
          timestamp: pos.timestamp,
        });
      },
      (err) => {
        setGpsTracking(false);
        setGpsError(
          err.code === err.PERMISSION_DENIED
            ? 'Location permission denied. Enable GPS access in your browser to use live alerts.'
            : `GPS unavailable: ${err.message}`,
        );
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 },
    );
  }, []);

  const requestSingleLocation = useCallback((): Promise<GeoPoint | null> => {
    return new Promise((resolve) => {
      if (!('geolocation' in navigator)) {
        setGpsError('Geolocation API is unavailable on this device.');
        resolve(null);
        return;
      }
      setGpsError(null);
      setGpsConsentGranted(true);
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const pt: GeoPoint = {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            accuracy: pos.coords.accuracy,
            heading: pos.coords.heading,
            speed: pos.coords.speed,
            timestamp: pos.timestamp,
          };
          setUserLocation(pt);
          resolve(pt);
        },
        (err) => {
          setGpsError(
            err.code === err.PERMISSION_DENIED
              ? 'Location permission denied. Pick a point on the map or enter coordinates manually.'
              : `Could not acquire GPS fix: ${err.message}`,
          );
          resolve(null);
        },
        { enableHighAccuracy: true, timeout: 12000 },
      );
    });
  }, []);

  const simulateLocation = useCallback((point: GeoPoint) => {
    setGpsError(null);
    setUserLocation(point);
  }, []);

  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  const savePrefs = useCallback(
    async (next: NotificationPrefs) => {
      setLocalPrefs(next);
      if (user) {
        await updatePreferences(next);
      }
    },
    [updatePreferences, user],
  );

  const dismissActiveAlert = useCallback(() => setActiveAlert(null), []);
  const clearAlerts = useCallback(() => {
    setAlerts([]);
    setActiveAlert(null);
  }, []);

  return (
    <LiveSafetyContext.Provider
      value={{
        hazards: hazardsWithDistance,
        stats,
        dbEngine,
        loadingHazards,
        hazardsError,
        includeDemo,
        setIncludeDemo,
        refreshHazards,
        userLocation,
        gpsTracking,
        gpsError,
        gpsConsentGranted,
        startGpsTracking,
        stopGpsTracking,
        requestSingleLocation,
        simulateLocation,
        prefs,
        savePrefs,
        activeAlert,
        alerts,
        dismissActiveAlert,
        clearAlerts,
        speakAlert,
      }}
    >
      {children}
    </LiveSafetyContext.Provider>
  );
};

export function useLiveSafety(): LiveSafetyContextValue {
  const ctx = useContext(LiveSafetyContext);
  if (!ctx) throw new Error('useLiveSafety must be used inside LiveSafetyProvider');
  return ctx;
}
