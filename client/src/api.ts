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

const TOKEN_KEY = 'speedbump_map_token';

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

async function request<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(options.headers);
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(path, { ...options, headers });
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
  return (await res.text()) as T;
}

export const api = {
  health: () =>
    request<{ status: string; service: string; database: string; timestamp: string }>(
      '/api/health',
    ),

  register: (payload: { name: string; email: string; password: string }) =>
    request<{ token: string; user: User }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (payload: { email: string; password: string }) =>
    request<{ token: string; user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  me: () => request<UserProfileResponse>('/api/auth/me'),

  updatePreferences: (prefs: NotificationPrefs) =>
    request<{ user: User }>('/api/auth/preferences', {
      method: 'PUT',
      body: JSON.stringify(prefs),
    }),

  listHazards: (params: {
    lat?: number;
    lng?: number;
    radius?: number;
    type?: HazardType | '';
    severity?: Severity | '';
    status?: VerificationStatus | '';
    includeDemo?: boolean;
    q?: string;
  } = {}) => {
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
    return request<{ hazards: Hazard[]; stats: HazardStats; engine: string }>(
      `/api/hazards${suffix}`,
    );
  },

  checkDuplicate: (lat: number, lng: number, type?: HazardType) => {
    const qs = new URLSearchParams({ lat: String(lat), lng: String(lng) });
    if (type) qs.set('type', type);
    return request<{ radiusMeters: number; duplicates: Hazard[] }>(
      `/api/hazards/check-duplicate?${qs.toString()}`,
    );
  },

  getHazardDetail: (id: string) =>
    request<{
      hazard: Hazard;
      verifications: VerificationItem[];
      nearbyHazards: Hazard[];
    }>(`/api/hazards/${encodeURIComponent(id)}`),

  createHazard: (formData: FormData) =>
    request<{ hazard: Hazard; message: string }>('/api/hazards', {
      method: 'POST',
      body: formData,
    }),

  verifyHazard: (
    id: string,
    payload: { verification_status: VerificationVote; comment?: string },
  ) =>
    request<{ hazard: Hazard; verifications: VerificationItem[] }>(
      `/api/hazards/${encodeURIComponent(id)}/verify`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),

  listSensorEvents: (status?: 'pending_review' | 'promoted' | 'dismissed') => {
    const suffix = status ? `?status=${status}` : '';
    return request<{ events: SensorEvent[] }>(`/api/sensors/events${suffix}`);
  },

  submitSensorEvent: (payload: {
    latitude: number;
    longitude: number;
    peak_accel: number;
    detection_confidence: number;
    suggested_type: HazardType;
    acceleration_data: Record<string, unknown>;
    gyroscope_data?: Record<string, unknown> | null;
  }) =>
    request<{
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
    }),

  promoteSensorEvent: (
    eventId: string,
    payload?: { hazard_type?: HazardType; severity?: Severity; description?: string },
  ) =>
    request<{ event: SensorEvent; hazard: Hazard }>(
      `/api/sensors/events/${encodeURIComponent(eventId)}/promote`,
      {
        method: 'POST',
        body: JSON.stringify(payload ?? {}),
      },
    ),

  dismissSensorEvent: (eventId: string) =>
    request<{ event: SensorEvent }>(
      `/api/sensors/events/${encodeURIComponent(eventId)}/dismiss`,
      { method: 'POST' },
    ),

  adminSummary: (params: { from?: string; to?: string; includeDemo?: boolean } = {}) => {
    const qs = new URLSearchParams();
    if (params.from) qs.set('from', params.from);
    if (params.to) qs.set('to', params.to);
    if (params.includeDemo === false) qs.set('includeDemo', 'false');
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<AdminSummaryResponse>(`/api/admin/summary${suffix}`);
  },

  adminUpdateStatus: (hazardId: string, verification_status: VerificationStatus) =>
    request<{ hazard: Hazard }>(`/api/admin/hazards/${encodeURIComponent(hazardId)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ verification_status }),
    }),

  adminSharePackage: (params: { from?: string; to?: string; includeDemo?: boolean } = {}) => {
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
    const qs = new URLSearchParams();
    if (params.from) qs.set('from', params.from);
    if (params.to) qs.set('to', params.to);
    if (params.includeDemo === false) qs.set('includeDemo', 'false');
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const token = getStoredToken();
    const res = await fetch(`/api/admin/export/${format}${suffix}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      throw new ApiError(res.status, `Failed to export ${format.toUpperCase()} report.`);
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `speedbump-map-report-${new Date().toISOString().slice(0, 10)}.${format}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },
};
