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
} from '../types';
import { haversineMeters } from './geo';

const STORAGE_KEY = 'speedbump_map_offline_db_v1';

interface OfflineState {
  users: Array<User & { password: string }>;
  hazards: Hazard[];
  verifications: Array<VerificationItem & { user_id: string }>;
  sensorEvents: SensorEvent[];
  currentUserId: string | null;
}

const DEFAULT_PREFS: NotificationPrefs = {
  enabled: true,
  voiceAlerts: true,
  alertRadiusMeters: 250,
  minSeverity: 'Low',
  cooldownSeconds: 90,
};

function uid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `local-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function createInitialState(): OfflineState {
  const now = Date.now();
  const daysAgo = (d: number) => new Date(now - d * 86_400_000).toISOString();

  const users: Array<User & { password: string }> = [
    {
      user_id: '00000000-0000-4000-8000-000000000001',
      name: 'Aarav Sharma',
      email: 'driver@speedbumpmap.demo',
      password: 'Password123!',
      role: 'driver',
      notification_prefs: { ...DEFAULT_PREFS },
      created_at: daysAgo(14),
    },
    {
      user_id: '00000000-0000-4000-8000-000000000009',
      name: 'Municipal Inspector',
      email: 'admin@speedbumpmap.demo',
      password: 'AdminPassword123!',
      role: 'admin',
      notification_prefs: { ...DEFAULT_PREFS },
      created_at: daysAgo(30),
    },
  ];

  const hazards: Hazard[] = [
    {
      hazard_id: 'demo-1',
      user_id: users[0].user_id,
      reporter_label: 'Aarav S.',
      hazard_type: 'pothole',
      latitude: 12.9718,
      longitude: 77.5948,
      severity: 'High',
      description: 'Deep pothole in right lane near MG Road metro junction. Causes sharp wheel drop at 30+ km/h.',
      image_url: null,
      verification_status: 'Verified',
      source: 'manual',
      is_demo: true,
      confidence_score: 0.91,
      confirmations: 2,
      repaired_votes: 0,
      disputed_votes: 0,
      created_at: daysAgo(2),
      updated_at: daysAgo(2),
    },
    {
      hazard_id: 'demo-2',
      user_id: null,
      reporter_label: 'Auto Sensor',
      hazard_type: 'speed_bump',
      latitude: 12.9752,
      longitude: 77.5989,
      severity: 'Medium',
      description: 'Unmarked wide speed bump near park entrance; faded paint and no advance warning signage.',
      image_url: null,
      verification_status: 'Verified',
      source: 'sensor',
      is_demo: true,
      confidence_score: 0.86,
      confirmations: 2,
      repaired_votes: 0,
      disputed_votes: 0,
      created_at: daysAgo(4),
      updated_at: daysAgo(4),
    },
    {
      hazard_id: 'demo-3',
      user_id: users[0].user_id,
      reporter_label: 'Aarav S.',
      hazard_type: 'damaged_road',
      latitude: 12.9681,
      longitude: 77.6012,
      severity: 'High',
      description: 'Crumbling asphalt strip after utility trench repair spanning roughly 15 meters.',
      image_url: null,
      verification_status: 'Pending',
      source: 'manual',
      is_demo: true,
      confidence_score: 0.56,
      confirmations: 1,
      repaired_votes: 0,
      disputed_votes: 0,
      created_at: daysAgo(1),
      updated_at: daysAgo(1),
    },
    {
      hazard_id: 'demo-4',
      user_id: null,
      reporter_label: 'Auto Sensor',
      hazard_type: 'uneven_surface',
      latitude: 12.9788,
      longitude: 77.5904,
      severity: 'Low',
      description: 'Mild rutting and sunken manhole cover height mismatch on the inner curb lane.',
      image_url: null,
      verification_status: 'Pending',
      source: 'sensor',
      is_demo: true,
      confidence_score: 0.48,
      confirmations: 0,
      repaired_votes: 0,
      disputed_votes: 0,
      created_at: daysAgo(1),
      updated_at: daysAgo(1),
    },
    {
      hazard_id: 'demo-5',
      user_id: users[0].user_id,
      reporter_label: 'Aarav S.',
      hazard_type: 'pothole',
      latitude: 12.9649,
      longitude: 77.592,
      severity: 'Medium',
      description: 'Cluster of two water-filled potholes after rain; patched with cold-mix asphalt.',
      image_url: null,
      verification_status: 'Resolved',
      source: 'manual',
      is_demo: true,
      confidence_score: 0.94,
      confirmations: 1,
      repaired_votes: 2,
      disputed_votes: 0,
      created_at: daysAgo(9),
      updated_at: daysAgo(3),
    },
    {
      hazard_id: 'demo-6',
      user_id: users[0].user_id,
      reporter_label: 'Aarav S.',
      hazard_type: 'other',
      latitude: 12.9735,
      longitude: 77.6056,
      severity: 'High',
      description: 'Collapsed storm-drain grate edge projecting 5 cm above road surface near bus bay.',
      image_url: null,
      verification_status: 'Verified',
      source: 'manual',
      is_demo: true,
      confidence_score: 0.89,
      confirmations: 2,
      repaired_votes: 0,
      disputed_votes: 0,
      created_at: daysAgo(3),
      updated_at: daysAgo(2),
    },
  ];

  const sensorEvents: SensorEvent[] = [
    {
      event_id: 'demo-sensor-1',
      user_id: users[0].user_id,
      latitude: 12.9742,
      longitude: 77.5961,
      acceleration_data: { samples: [0.3, 0.9, 6.8, -4.1, 2.2, 0.4], unit: 'm/s2' },
      gyroscope_data: { alpha: 0.4, beta: 3.1, gamma: 0.8 },
      peak_accel: 6.8,
      detection_confidence: 0.74,
      suggested_type: 'pothole',
      status: 'pending_review',
      hazard_id: null,
      created_at: new Date(now - 2 * 3_600_000).toISOString(),
    },
  ];

  return { users, hazards, verifications: [], sensorEvents, currentUserId: null };
}

function loadState(): OfflineState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const initial = createInitialState();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
      return initial;
    }
    return JSON.parse(raw) as OfflineState;
  } catch {
    return createInitialState();
  }
}

function saveState(state: OfflineState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}

function stripPassword(u: User & { password: string }): User {
  const { password: _pw, ...pub } = u;
  return pub;
}

function anonymize(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length <= 1) return parts[0] || 'Driver';
  return `${parts[0]} ${parts[1][0].toUpperCase()}.`;
}

export const offlineStore = {
  register(payload: { name: string; email: string; password: string }) {
    const state = loadState();
    if (state.users.some((u) => u.email.toLowerCase() === payload.email.toLowerCase())) {
      throw new Error('An account with this email already exists on this device.');
    }
    const created: User & { password: string } = {
      user_id: uid(),
      name: payload.name.trim(),
      email: payload.email.trim().toLowerCase(),
      password: payload.password,
      role: 'driver',
      notification_prefs: { ...DEFAULT_PREFS },
      created_at: new Date().toISOString(),
    };
    state.users.push(created);
    state.currentUserId = created.user_id;
    saveState(state);
    return { token: `offline:${created.user_id}`, user: stripPassword(created) };
  },

  login(payload: { email: string; password: string }) {
    const state = loadState();
    const user = state.users.find(
      (u) => u.email.toLowerCase() === payload.email.toLowerCase(),
    );
    if (!user || user.password !== payload.password) {
      throw new Error('Invalid email or password.');
    }
    state.currentUserId = user.user_id;
    saveState(state);
    return { token: `offline:${user.user_id}`, user: stripPassword(user) };
  },

  me(token: string | null): UserProfileResponse {
    const state = loadState();
    const userId = token?.startsWith('offline:') ? token.slice(8) : state.currentUserId;
    const user = state.users.find((u) => u.user_id === userId);
    if (!user) throw new Error('Session not found.');
    const myReports = state.hazards.filter((h) => h.user_id === user.user_id);
    const myVotes = state.verifications.filter((v) => v.user_id === user.user_id).length;
    return {
      user: stripPassword(user),
      stats: {
        reportsCount: myReports.length,
        verifiedReportsCount: myReports.filter((r) => r.verification_status === 'Verified').length,
        resolvedReportsCount: myReports.filter((r) => r.verification_status === 'Resolved').length,
        verificationsCount: myVotes,
      },
      recentReports: myReports.slice(0, 20),
    };
  },

  updatePreferences(token: string | null, prefs: NotificationPrefs) {
    const state = loadState();
    const userId = token?.startsWith('offline:') ? token.slice(8) : state.currentUserId;
    const user = state.users.find((u) => u.user_id === userId);
    if (!user) throw new Error('Sign in required.');
    user.notification_prefs = prefs;
    saveState(state);
    return { user: stripPassword(user) };
  },

  listHazards(params: {
    lat?: number;
    lng?: number;
    radius?: number;
    type?: HazardType | '';
    severity?: Severity | '';
    status?: VerificationStatus | '';
    includeDemo?: boolean;
    q?: string;
  } = {}): { hazards: Hazard[]; stats: HazardStats; engine: string } {
    const state = loadState();
    let list = state.hazards.filter((h) => {
      if (params.type && h.hazard_type !== params.type) return false;
      if (params.severity && h.severity !== params.severity) return false;
      if (params.status && h.verification_status !== params.status) return false;
      if (params.includeDemo === false && h.is_demo) return false;
      if (params.q) {
        const q = params.q.toLowerCase();
        if (!h.description.toLowerCase().includes(q) && !h.hazard_type.toLowerCase().includes(q)) {
          return false;
        }
      }
      return true;
    });

    if (params.lat !== undefined && params.lng !== undefined) {
      list = list
        .map((h) => ({
          ...h,
          distance_meters: Math.round(
            haversineMeters(params.lat!, params.lng!, h.latitude, h.longitude),
          ),
        }))
        .filter((h) => !params.radius || (h.distance_meters ?? Infinity) <= params.radius)
        .sort((a, b) => (a.distance_meters ?? 0) - (b.distance_meters ?? 0));
    }

    const stats: HazardStats = {
      total: list.length,
      verified: list.filter((h) => h.verification_status === 'Verified').length,
      pending: list.filter((h) => h.verification_status === 'Pending').length,
      resolved: list.filter((h) => h.verification_status === 'Resolved').length,
      highSeverity: list.filter(
        (h) => h.severity === 'High' && h.verification_status !== 'Resolved',
      ).length,
      demoCount: list.filter((h) => h.is_demo).length,
    };

    return { hazards: list, stats, engine: 'android-local-offline' };
  },

  checkDuplicate(lat: number, lng: number, type?: HazardType) {
    const { hazards } = this.listHazards({ lat, lng, radius: 35, includeDemo: true });
    return {
      radiusMeters: 35,
      duplicates: hazards.filter(
        (h) => h.verification_status !== 'Resolved' && (!type || h.hazard_type === type),
      ),
    };
  },

  getHazardDetail(id: string) {
    const state = loadState();
    const hazard = state.hazards.find((h) => h.hazard_id === id);
    if (!hazard) throw new Error('Hazard report not found.');
    const verifications = state.verifications
      .filter((v) => v.hazard_id === id)
      .map(({ user_id: _u, ...pub }) => pub);
    const nearbyHazards = state.hazards
      .filter(
        (h) =>
          h.hazard_id !== id &&
          haversineMeters(hazard.latitude, hazard.longitude, h.latitude, h.longitude) <= 300,
      )
      .map((h) => ({
        ...h,
        distance_meters: Math.round(
          haversineMeters(hazard.latitude, hazard.longitude, h.latitude, h.longitude),
        ),
      }))
      .slice(0, 5);
    return { hazard, verifications, nearbyHazards };
  },

  createHazard(token: string | null, formData: FormData) {
    const state = loadState();
    const userId = token?.startsWith('offline:') ? token.slice(8) : state.currentUserId;
    const user = state.users.find((u) => u.user_id === userId);
    if (!user) throw new Error('Please sign in first.');

    const hazard_type = String(formData.get('hazard_type') || 'pothole') as HazardType;
    const severity = String(formData.get('severity') || 'Medium') as Severity;
    const latitude = Number(formData.get('latitude'));
    const longitude = Number(formData.get('longitude'));
    const description = String(formData.get('description') || '').trim();
    const now = new Date().toISOString();

    const hazard: Hazard = {
      hazard_id: uid(),
      user_id: user.user_id,
      reporter_label: anonymize(user.name),
      hazard_type,
      latitude,
      longitude,
      severity,
      description,
      image_url: null,
      verification_status: 'Pending',
      source: 'manual',
      is_demo: false,
      confidence_score: 0.45,
      confirmations: 0,
      repaired_votes: 0,
      disputed_votes: 0,
      created_at: now,
      updated_at: now,
    };

    state.hazards.unshift(hazard);
    saveState(state);
    return { hazard, message: 'Saved on device (offline mode).' };
  },

  verifyHazard(
    token: string | null,
    id: string,
    payload: { verification_status: VerificationVote; comment?: string },
  ) {
    const state = loadState();
    const userId = token?.startsWith('offline:') ? token.slice(8) : state.currentUserId;
    const user = state.users.find((u) => u.user_id === userId);
    if (!user) throw new Error('Please sign in first.');

    const hazard = state.hazards.find((h) => h.hazard_id === id);
    if (!hazard) throw new Error('Hazard report not found.');

    const existing = state.verifications.find(
      (v) => v.hazard_id === id && v.user_id === user.user_id,
    );
    const now = new Date().toISOString();
    if (existing) {
      existing.verification_status = payload.verification_status;
      existing.comment = payload.comment || '';
      existing.created_at = now;
    } else {
      state.verifications.unshift({
        verification_id: uid(),
        hazard_id: id,
        user_id: user.user_id,
        voter_label: anonymize(user.name),
        verification_status: payload.verification_status,
        comment: payload.comment || '',
        created_at: now,
      });
    }

    const votes = state.verifications.filter((v) => v.hazard_id === id);
    hazard.confirmations = votes.filter((v) => v.verification_status === 'Confirmed').length;
    hazard.repaired_votes = votes.filter((v) => v.verification_status === 'Repaired').length;
    hazard.disputed_votes = votes.filter((v) => v.verification_status === 'Disputed').length;
    hazard.confidence_score = Math.max(
      0.05,
      Math.min(0.99, 0.35 + hazard.confirmations * 0.22 - hazard.disputed_votes * 0.18),
    );
    if (hazard.repaired_votes >= 2 || (user.role === 'admin' && payload.verification_status === 'Repaired')) {
      hazard.verification_status = 'Resolved';
    } else if (hazard.confirmations >= 2) {
      hazard.verification_status = 'Verified';
    }
    hazard.updated_at = now;
    saveState(state);

    return {
      hazard,
      verifications: votes.map(({ user_id: _u, ...pub }) => pub),
    };
  },

  listSensorEvents(status?: 'pending_review' | 'promoted' | 'dismissed') {
    const state = loadState();
    const events = status
      ? state.sensorEvents.filter((e) => e.status === status)
      : state.sensorEvents;
    return { events };
  },

  submitSensorEvent(payload: {
    latitude: number;
    longitude: number;
    peak_accel: number;
    detection_confidence: number;
    suggested_type: HazardType;
    acceleration_data: Record<string, unknown>;
    gyroscope_data?: Record<string, unknown> | null;
  }) {
    if (payload.peak_accel < 2.5 || payload.detection_confidence < 0.25) {
      return { accepted: false, reason: 'Filtered as low-magnitude road noise.' };
    }
    const state = loadState();
    const event: SensorEvent = {
      event_id: uid(),
      user_id: state.currentUserId,
      latitude: payload.latitude,
      longitude: payload.longitude,
      acceleration_data: payload.acceleration_data,
      gyroscope_data: payload.gyroscope_data ?? null,
      peak_accel: payload.peak_accel,
      detection_confidence: payload.detection_confidence,
      suggested_type: payload.suggested_type,
      status: 'pending_review',
      hazard_id: null,
      created_at: new Date().toISOString(),
    };
    state.sensorEvents.unshift(event);
    saveState(state);
    return {
      accepted: true,
      event,
      validationRecommendation: 'queued_for_review',
      note: 'Stored on device for validation (offline mode).',
    };
  },

  promoteSensorEvent(eventId: string) {
    const state = loadState();
    const ev = state.sensorEvents.find((e) => e.event_id === eventId);
    if (!ev) throw new Error('Sensor event not found.');
    const now = new Date().toISOString();
    const hazard: Hazard = {
      hazard_id: uid(),
      user_id: state.currentUserId,
      reporter_label: 'Auto Sensor',
      hazard_type: ev.suggested_type,
      latitude: ev.latitude,
      longitude: ev.longitude,
      severity: ev.peak_accel >= 8 ? 'High' : ev.peak_accel >= 5 ? 'Medium' : 'Low',
      description: `Promoted from sensor detection (peak ${ev.peak_accel.toFixed(1)} m/s²).`,
      image_url: null,
      verification_status: 'Pending',
      source: 'sensor',
      is_demo: false,
      confidence_score: Math.min(0.65, ev.detection_confidence * 0.75),
      confirmations: 0,
      repaired_votes: 0,
      disputed_votes: 0,
      created_at: now,
      updated_at: now,
    };
    ev.status = 'promoted';
    ev.hazard_id = hazard.hazard_id;
    state.hazards.unshift(hazard);
    saveState(state);
    return { event: ev, hazard };
  },

  dismissSensorEvent(eventId: string) {
    const state = loadState();
    const ev = state.sensorEvents.find((e) => e.event_id === eventId);
    if (!ev) throw new Error('Sensor event not found.');
    ev.status = 'dismissed';
    saveState(state);
    return { event: ev };
  },

  adminSummary(params: { from?: string; to?: string; includeDemo?: boolean } = {}): AdminSummaryResponse {
    const state = loadState();
    const hazards = state.hazards.filter((h) => {
      if (params.includeDemo === false && h.is_demo) return false;
      if (params.from && h.created_at < `${params.from}T00:00:00.000Z`) return false;
      if (params.to && h.created_at > `${params.to}T23:59:59.999Z`) return false;
      return true;
    });
    const pendingSensorEvents = state.sensorEvents.filter((e) => e.status === 'pending_review');
    return {
      dateRangeLabel:
        params.from || params.to
          ? `${params.from || 'Beginning'} to ${params.to || 'Today'}`
          : 'All recorded dates (offline device)',
      engine: 'android-local-offline',
      kpis: {
        total: hazards.length,
        verified: hazards.filter((h) => h.verification_status === 'Verified').length,
        unresolved: hazards.filter((h) => h.verification_status !== 'Resolved').length,
        resolved: hazards.filter((h) => h.verification_status === 'Resolved').length,
        highSeverity: hazards.filter(
          (h) => h.severity === 'High' && h.verification_status !== 'Resolved',
        ).length,
        pendingSensorEvents: pendingSensorEvents.length,
        demoRecords: hazards.filter((h) => h.is_demo).length,
        liveRecords: hazards.filter((h) => !h.is_demo).length,
      },
      bySeverity: {
        High: hazards.filter((h) => h.severity === 'High').length,
        Medium: hazards.filter((h) => h.severity === 'Medium').length,
        Low: hazards.filter((h) => h.severity === 'Low').length,
      },
      byType: {
        pothole: hazards.filter((h) => h.hazard_type === 'pothole').length,
        speed_bump: hazards.filter((h) => h.hazard_type === 'speed_bump').length,
        damaged_road: hazards.filter((h) => h.hazard_type === 'damaged_road').length,
        uneven_surface: hazards.filter((h) => h.hazard_type === 'uneven_surface').length,
        other: hazards.filter((h) => h.hazard_type === 'other').length,
      },
      hotspots: [],
      hazards,
      pendingSensorEvents,
    };
  },

  adminUpdateStatus(hazardId: string, status: VerificationStatus) {
    const state = loadState();
    const h = state.hazards.find((item) => item.hazard_id === hazardId);
    if (!h) throw new Error('Hazard not found.');
    h.verification_status = status;
    h.updated_at = new Date().toISOString();
    saveState(state);
    return { hazard: h };
  },
};
