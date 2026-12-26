import type {
  AdminSummaryResponse,
  Hazard,
  HazardStats,
  HazardType,
  NotificationPrefs,
  SensorEvent,
  Severity,
  User,
  UserProfileResponse,
  VerificationItem,
  VerificationStatus,
  VerificationVote,
} from './types';
import { offlineStore } from './utils/offlineStore';

const TOKEN_KEY = 'speedbump_map_token';
const API_BASE_KEY = 'speedbump_map_api_base';

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(TOKEN_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function getApiBaseUrl(): string {
  try {
    const saved = localStorage.getItem(API_BASE_KEY);
    if (saved && saved.trim()) return saved.trim().replace(/\/+$/, '');
  } catch {
    // ignore
  }
  const envBase = (import.meta.env.VITE_API_BASE_URL as string | undefined) || '';
  return envBase.trim().replace(/\/+$/, '');
}

export function setApiBaseUrl(url: string): void {
  try {
    const cleaned = url.trim().replace(/\/+$/, '');
    if (cleaned) {
      localStorage.setItem(API_BASE_KEY, cleaned);
    } else {
      localStorage.removeItem(API_BASE_KEY);
    }
  } catch {
    // ignore
  }
}

function isNativeOrOfflineBuild(): boolean {
  if (import.meta.env.VITE_OFFLINE_DEMO_FALLBACK === 'true') return true;
  if (typeof window === 'undefined') return false;
  const w = window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } };
  if (w.Capacitor?.isNativePlatform?.()) return true;
  return window.location.protocol === 'capacitor:' || window.location.protocol === 'file:';
}

function shouldFallbackToOffline(err: unknown): boolean {
  if (!isNativeOrOfflineBuild()) return false;
  if (err instanceof ApiError && err.status >= 400 && err.status < 500) {
    // Real server responded with validation/auth error — don't swallow it
    return false;
  }
  return true;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public data?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const baseUrl = getApiBaseUrl();
  const headers = new Headers(options.headers);
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`${baseUrl}${path}`, { ...options, headers });
  const contentType = res.headers.get('content-type') || '';

  if (!res.ok) {
    let errorMessage = `Request failed (${res.status})`;
    let errorData: unknown;
    if (contentType.includes('application/json')) {
      try {
        errorData = await res.json();
        if (errorData && typeof errorData === 'object' && 'error' in errorData) {
          errorMessage = String((errorData as { error: unknown }).error);
        }
      } catch {
        // ignore JSON parse error
      }
    }
    throw new ApiError(res.status, errorMessage, errorData);
  }

  if (contentType.includes('application/json')) {
    return (await res.json()) as T;
  }
  // If Capacitor WebView served index.html for an unknown /api route, treat as offline
  if (path.startsWith('/api/') && isNativeOrOfflineBuild()) {
    throw new Error('No backend API server connected.');
  }
  return (await res.text()) as T;
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export const api = {
  health: () =>
    request<{ status: string; service: string; database: string; timestamp: string }>(
      '/api/health',
    ).catch(() => {
      if (isNativeOrOfflineBuild()) {
        return {
          status: 'ok',
          service: 'SpeedBump Map (Offline Android)',
          database: 'android-local-offline',
          timestamp: new Date().toISOString(),
        };
      }
      throw new Error('Backend server unreachable.');
    }),

  register: async (payload: { name: string; email: string; password: string }) => {
    try {
      return await request<{ token: string; user: User }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    } catch (err) {
      if (shouldFallbackToOffline(err)) return offlineStore.register(payload);
      throw err;
    }
  },

  login: async (payload: { email: string; password: string }) => {
    try {
      return await request<{ token: string; user: User }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    } catch (err) {
      if (shouldFallbackToOffline(err)) return offlineStore.login(payload);
      throw err;
    }
  },

  me: async () => {
    const token = getStoredToken();
    if (token?.startsWith('offline:')) return offlineStore.me(token);
    try {
      return await request<UserProfileResponse>('/api/auth/me');
    } catch (err) {
      if (shouldFallbackToOffline(err)) return offlineStore.me(token);
      throw err;
    }
  },

  updatePreferences: async (prefs: NotificationPrefs) => {
    const token = getStoredToken();
    if (token?.startsWith('offline:')) return offlineStore.updatePreferences(token, prefs);
    try {
      return await request<{ user: User }>('/api/auth/preferences', {
        method: 'PUT',
        body: JSON.stringify(prefs),
      });
    } catch (err) {
      if (shouldFallbackToOffline(err)) return offlineStore.updatePreferences(token, prefs);
      throw err;
    }
  },

  listHazards: async (
    params: {
      lat?: number;
      lng?: number;
      radius?: number;
      type?: HazardType | '';
      severity?: Severity | '';
      status?: VerificationStatus | '';
      includeDemo?: boolean;
      q?: string;
    } = {},
  ) => {
    try {
      const qs = new URLSearchParams();
      if (params.lat !== undefined) qs.set('lat', String(params.lat));
      if (params.lng !== undefined) qs.set('lng', String(params.lng));
      if (params.radius !== undefined) qs.set('radius', String(params.radius));
      if (params.type) qs.set('type', params.type);
      if (params.severity) qs.set('severity', params.severity);
      if (params.status) qs.set('status', params.status);
      if (params.includeDemo === false) qs.set('includeDemo', 'false');
      if (params.q) qs.set('q', params.q);
      const suffix = qs.toString() ? `?${qs.toString()}` : '';
      return await request<{ hazards: Hazard[]; stats: HazardStats; engine: string }>(
        `/api/hazards${suffix}`,
      );
    } catch (err) {
      if (shouldFallbackToOffline(err)) return offlineStore.listHazards(params);
      throw err;
    }
  },

  checkDuplicate: async (lat: number, lng: number, type?: HazardType) => {
    try {
      const qs = new URLSearchParams({ lat: String(lat), lng: String(lng) });
      if (type) qs.set('type', type);
      return await request<{ radiusMeters: number; duplicates: Hazard[] }>(
        `/api/hazards/check-duplicate?${qs.toString()}`,
      );
    } catch (err) {
      if (shouldFallbackToOffline(err)) return offlineStore.checkDuplicate(lat, lng, type);
      throw err;
    }
  },

  getHazardDetail: async (id: string) => {
    try {
      return await request<{
        hazard: Hazard;
        verifications: VerificationItem[];
        nearbyHazards: Hazard[];
      }>(`/api/hazards/${encodeURIComponent(id)}`);
    } catch (err) {
      if (shouldFallbackToOffline(err)) return offlineStore.getHazardDetail(id);
      throw err;
    }
  },

  createHazard: async (formData: FormData) => {
    const token = getStoredToken();
    if (token?.startsWith('offline:')) return offlineStore.createHazard(token, formData);
    try {
      return await request<{ hazard: Hazard; message: string }>('/api/hazards', {
        method: 'POST',
        body: formData,
      });
    } catch (err) {
      if (shouldFallbackToOffline(err)) return offlineStore.createHazard(token, formData);
      throw err;
    }
  },

  verifyHazard: async (
    id: string,
    payload: { verification_status: VerificationVote; comment?: string },
  ) => {
    const token = getStoredToken();
    if (token?.startsWith('offline:')) return offlineStore.verifyHazard(token, id, payload);
    try {
      return await request<{ hazard: Hazard; verifications: VerificationItem[] }>(
        `/api/hazards/${encodeURIComponent(id)}/verify`,
        {
          method: 'POST',
          body: JSON.stringify(payload),
        },
      );
    } catch (err) {
      if (shouldFallbackToOffline(err)) return offlineStore.verifyHazard(token, id, payload);
      throw err;
    }
  },

  listSensorEvents: async (status?: 'pending_review' | 'promoted' | 'dismissed') => {
    try {
      const suffix = status ? `?status=${status}` : '';
      return await request<{ events: SensorEvent[] }>(`/api/sensors/events${suffix}`);
    } catch (err) {
      if (shouldFallbackToOffline(err)) return offlineStore.listSensorEvents(status);
      throw err;
    }
  },

  submitSensorEvent: async (payload: {
    latitude: number;
    longitude: number;
    peak_accel: number;
    detection_confidence: number;
    suggested_type: HazardType;
    acceleration_data: Record<string, unknown>;
    gyroscope_data?: Record<string, unknown> | null;
  }) => {
    try {
      return await request<{
        accepted: boolean;
        event?: SensorEvent;
        reason?: string;
        clusterCount?: number;
        distinctContributors?: number;
        validationRecommendation?: string;
        note?: string;
      }>('/api/sensors/events', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    } catch (err) {
      if (shouldFallbackToOffline(err)) return offlineStore.submitSensorEvent(payload);
      throw err;
    }
  },

  promoteSensorEvent: async (
    eventId: string,
    payload?: { hazard_type?: HazardType; severity?: Severity; description?: string },
  ) => {
    const token = getStoredToken();
    if (token?.startsWith('offline:')) return offlineStore.promoteSensorEvent(eventId);
    try {
      return await request<{ event: SensorEvent; hazard: Hazard }>(
        `/api/sensors/events/${encodeURIComponent(eventId)}/promote`,
        {
          method: 'POST',
          body: JSON.stringify(payload ?? {}),
        },
      );
    } catch (err) {
      if (shouldFallbackToOffline(err)) return offlineStore.promoteSensorEvent(eventId);
      throw err;
    }
  },

  dismissSensorEvent: async (eventId: string) => {
    const token = getStoredToken();
    if (token?.startsWith('offline:')) return offlineStore.dismissSensorEvent(eventId);
    try {
      return await request<{ event: SensorEvent }>(
        `/api/sensors/events/${encodeURIComponent(eventId)}/dismiss`,
        { method: 'POST' },
      );
    } catch (err) {
      if (shouldFallbackToOffline(err)) return offlineStore.dismissSensorEvent(eventId);
      throw err;
    }
  },

  adminSummary: async (params: { from?: string; to?: string; includeDemo?: boolean } = {}) => {
    const token = getStoredToken();
    if (token?.startsWith('offline:')) return offlineStore.adminSummary(params);
    try {
      const qs = new URLSearchParams();
      if (params.from) qs.set('from', params.from);
      if (params.to) qs.set('to', params.to);
      if (params.includeDemo === false) qs.set('includeDemo', 'false');
      const suffix = qs.toString() ? `?${qs.toString()}` : '';
      return await request<AdminSummaryResponse>(`/api/admin/summary${suffix}`);
    } catch (err) {
      if (shouldFallbackToOffline(err)) return offlineStore.adminSummary(params);
      throw err;
    }
  },

  adminUpdateStatus: async (hazardId: string, verification_status: VerificationStatus) => {
    const token = getStoredToken();
    if (token?.startsWith('offline:')) {
      return offlineStore.adminUpdateStatus(hazardId, verification_status);
    }
    try {
      return await request<{ hazard: Hazard }>(
        `/api/admin/hazards/${encodeURIComponent(hazardId)}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({ verification_status }),
        },
      );
    } catch (err) {
      if (shouldFallbackToOffline(err)) {
        return offlineStore.adminUpdateStatus(hazardId, verification_status);
      }
      throw err;
    }
  },

  adminSharePackage: async (
    params: { from?: string; to?: string; includeDemo?: boolean } = {},
  ) => {
    const token = getStoredToken();
    if (token?.startsWith('offline:')) {
      const summary = offlineStore.adminSummary(params);
      return {
        schemaVersion: '1.0',
        provider: 'SpeedBump Map (Offline Android)',
        generatedAt: new Date().toISOString(),
        geojson: {
          type: 'FeatureCollection',
          features: summary.hazards.map((h) => ({
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [h.longitude, h.latitude] },
            properties: {
              hazard_id: h.hazard_id,
              hazard_type: h.hazard_type,
              severity: h.severity,
              verification_status: h.verification_status,
              is_demo: h.is_demo,
              description: h.description,
            },
          })),
        },
      };
    }
    const qs = new URLSearchParams();
    if (params.from) qs.set('from', params.from);
    if (params.to) qs.set('to', params.to);
    if (params.includeDemo === false) qs.set('includeDemo', 'false');
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<Record<string, unknown>>(`/api/admin/share-package${suffix}`);
  },

  downloadAdminExport: async (
    format: 'csv' | 'pdf',
    params: { from?: string; to?: string; includeDemo?: boolean } = {},
  ) => {
    const token = getStoredToken();
    if (token?.startsWith('offline:') && format === 'csv') {
      const { hazards } = offlineStore.adminSummary(params);
      const header = 'hazard_id,hazard_type,severity,verification_status,latitude,longitude,is_demo,description';
      const rows = hazards.map((h) =>
        [
          h.hazard_id,
          h.hazard_type,
          h.severity,
          h.verification_status,
          h.latitude,
          h.longitude,
          h.is_demo,
          `"${h.description.replace(/"/g, '""')}"`,
        ].join(','),
      );
      downloadBlob(
        new Blob([[header, ...rows].join('\r\n')], { type: 'text/csv;charset=utf-8' }),
        `speedbump-map-report-${new Date().toISOString().slice(0, 10)}.csv`,
      );
      return;
    }

    const qs = new URLSearchParams();
    if (params.from) qs.set('from', params.from);
    if (params.to) qs.set('to', params.to);
    if (params.includeDemo === false) qs.set('includeDemo', 'false');
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const baseUrl = getApiBaseUrl();
    const res = await fetch(`${baseUrl}/api/admin/export/${format}${suffix}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      throw new ApiError(res.status, `Failed to export ${format.toUpperCase()} report.`);
    }
    const blob = await res.blob();
    downloadBlob(
      blob,
      `speedbump-map-report-${new Date().toISOString().slice(0, 10)}.${format}`,
    );
  },
};
