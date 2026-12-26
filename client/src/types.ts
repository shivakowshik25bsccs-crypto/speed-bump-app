export type UserRole = 'driver' | 'admin';

export type HazardType =
  | 'pothole'
  | 'speed_bump'
  | 'damaged_road'
  | 'uneven_surface'
  | 'other';

export type Severity = 'Low' | 'Medium' | 'High';

export type VerificationStatus = 'Pending' | 'Verified' | 'Resolved';

export type VerificationVote = 'Confirmed' | 'Repaired' | 'Disputed';

export type HazardSource = 'manual' | 'sensor' | 'imported';

export interface NotificationPrefs {
  enabled: boolean;
  voiceAlerts: boolean;
  alertRadiusMeters: number;
  minSeverity: Severity;
  cooldownSeconds: number;
}

export interface User {
  user_id: string;
  name: string;
  email: string;
  role: UserRole;
  notification_prefs: NotificationPrefs;
  created_at: string;
}

export interface UserProfileResponse {
  user: User;
  stats: {
    reportsCount: number;
    verifiedReportsCount: number;
    resolvedReportsCount: number;
    verificationsCount: number;
  };
  recentReports: Hazard[];
}

export interface Hazard {
  hazard_id: string;
  user_id: string | null;
  reporter_label: string;
  hazard_type: HazardType;
  latitude: number;
  longitude: number;
  severity: Severity;
  description: string;
  image_url: string | null;
  verification_status: VerificationStatus;
  source: HazardSource;
  is_demo: boolean;
  confidence_score: number;
  confirmations: number;
  repaired_votes: number;
  disputed_votes: number;
  created_at: string;
  updated_at: string;
  distance_meters?: number;
}

export interface HazardStats {
  total: number;
  verified: number;
  pending: number;
  resolved: number;
  highSeverity: number;
  demoCount: number;
}

export interface VerificationItem {
  verification_id: string;
  hazard_id: string;
  voter_label: string;
  verification_status: VerificationVote;
  comment: string;
  created_at: string;
}

export interface SensorEvent {
  event_id: string;
  user_id: string | null;
  latitude: number;
  longitude: number;
  acceleration_data: Record<string, unknown>;
  gyroscope_data: Record<string, unknown> | null;
  peak_accel: number;
  detection_confidence: number;
  suggested_type: HazardType;
  status: 'pending_review' | 'promoted' | 'dismissed';
  hazard_id: string | null;
  created_at: string;
}

export interface Hotspot {
  cellKey: string;
  latitude: number;
  longitude: number;
  hazardCount: number;
  highSeverityCount: number;
  primaryType: HazardType;
  riskScore: number;
  riskLevel: 'Critical' | 'Elevated' | 'Moderate';
  hazardIds: string[];
}

export interface AdminSummaryResponse {
  dateRangeLabel: string;
  engine: string;
  kpis: {
    total: number;
    verified: number;
    unresolved: number;
    resolved: number;
    highSeverity: number;
    pendingSensorEvents: number;
    demoRecords: number;
    liveRecords: number;
  };
  bySeverity: { High: number; Medium: number; Low: number };
  byType: Record<HazardType, number>;
  hotspots: Hotspot[];
  hazards: Hazard[];
  pendingSensorEvents: SensorEvent[];
}

export interface DriverAlert {
  id: string;
  hazard_id: string;
  hazard_type: HazardType;
  severity: Severity;
  distanceMeters: number;
  message: string;
  timestamp: string;
  isDemo: boolean;
  dismissed?: boolean;
}

export type AppScreen =
  | 'home'
  | 'map'
  | 'report'
  | 'detail'
  | 'notifications'
  | 'profile'
  | 'admin'
  | 'auth';

export const HAZARD_META: Record<
  HazardType,
  { label: string; shortLabel: string; color: string; bg: string; border: string; description: string }
> = {
  pothole: {
    label: 'Pothole',
    shortLabel: 'Pothole',
    color: '#DC2626',
    bg: 'bg-red-50',
    border: 'border-red-200',
    description: 'Deep cavity or missing asphalt patch',
  },
  speed_bump: {
    label: 'Unmarked Speed Bump',
    shortLabel: 'Speed Bump',
    color: '#F97316',
    bg: 'bg-orange-50',
    border: 'border-orange-200',
    description: 'Unpainted or poorly signed breaker',
  },
  damaged_road: {
    label: 'Damaged Road',
    shortLabel: 'Damaged',
    color: '#B45309',
    bg: 'bg-amber-50',
    border: 'border-amber-200',
    description: 'Broken tarmac, cracks, or debris strip',
  },
  uneven_surface: {
    label: 'Uneven Surface',
    shortLabel: 'Uneven',
    color: '#0284C7',
    bg: 'bg-sky-50',
    border: 'border-sky-200',
    description: 'Rutting, sunken manhole, or ripples',
  },
  other: {
    label: 'Other Road Hazard',
    shortLabel: 'Other',
    color: '#475569',
    bg: 'bg-slate-100',
    border: 'border-slate-300',
    description: 'Drains, waterlogging, or obstructions',
  },
};
