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

export type SensorEventStatus = 'pending_review' | 'promoted' | 'dismissed';

export interface NotificationPrefs {
  enabled: boolean;
  voiceAlerts: boolean;
  alertRadiusMeters: number;
  minSeverity: Severity;
  cooldownSeconds: number;
}

export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  enabled: true,
  voiceAlerts: true,
  alertRadiusMeters: 250,
  minSeverity: 'Low',
  cooldownSeconds: 90,
};

export interface UserRecord {
  user_id: string;
  name: string;
  email: string;
  password_hash: string;
  role: UserRole;
  notification_prefs: NotificationPrefs;
  created_at: string;
}

export interface PublicUser {
  user_id: string;
  name: string;
  email: string;
  role: UserRole;
  notification_prefs: NotificationPrefs;
  created_at: string;
}

export interface HazardRecord {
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

export interface VerificationRecord {
  verification_id: string;
  hazard_id: string;
  user_id: string;
  voter_label: string;
  verification_status: VerificationVote;
  comment: string;
  created_at: string;
}

export interface SensorEventRecord {
  event_id: string;
  user_id: string | null;
  latitude: number;
  longitude: number;
  acceleration_data: Record<string, unknown>;
  gyroscope_data: Record<string, unknown> | null;
  peak_accel: number;
  detection_confidence: number;
  suggested_type: HazardType;
  status: SensorEventStatus;
  hazard_id: string | null;
  created_at: string;
}

export interface HazardFilter {
  lat?: number;
  lng?: number;
  radiusMeters?: number;
  type?: HazardType;
  severity?: Severity;
  status?: VerificationStatus;
  includeDemo?: boolean;
  fromDate?: string;
  toDate?: string;
  search?: string;
  limit?: number;
}

export interface CreateHazardInput {
  user_id: string | null;
  hazard_type: HazardType;
  latitude: number;
  longitude: number;
  severity: Severity;
  description: string;
  image_url?: string | null;
  source?: HazardSource;
  is_demo?: boolean;
  confidence_score?: number;
}

export interface CreateSensorEventInput {
  user_id: string | null;
  latitude: number;
  longitude: number;
  acceleration_data: Record<string, unknown>;
  gyroscope_data?: Record<string, unknown> | null;
  peak_accel: number;
  detection_confidence: number;
  suggested_type: HazardType;
}

export interface DatabaseAdapter {
  readonly engine: 'postgres-postgis' | 'sqlite-fallback';
  init(): Promise<void>;
  close(): Promise<void>;

  // Users
  findUserByEmail(email: string): Promise<UserRecord | null>;
  findUserById(userId: string): Promise<UserRecord | null>;
  createUser(input: {
    name: string;
    email: string;
    password_hash: string;
    role?: UserRole;
  }): Promise<UserRecord>;
  updateUserPrefs(userId: string, prefs: NotificationPrefs): Promise<UserRecord | null>;

  // Hazards
  listHazards(filter?: HazardFilter): Promise<HazardRecord[]>;
  getHazardById(hazardId: string): Promise<HazardRecord | null>;
  createHazard(input: CreateHazardInput): Promise<HazardRecord>;
  findNearbyHazards(
    lat: number,
    lng: number,
    radiusMeters: number,
    includeDemo?: boolean,
  ): Promise<HazardRecord[]>;
  updateHazardStatus(
    hazardId: string,
    status: VerificationStatus,
    confidenceScore?: number,
  ): Promise<HazardRecord | null>;
  listHazardsByUser(userId: string): Promise<HazardRecord[]>;

  // Verifications
  getVerificationsForHazard(hazardId: string): Promise<VerificationRecord[]>;
  upsertVerification(input: {
    hazard_id: string;
    user_id: string;
    verification_status: VerificationVote;
    comment?: string;
  }): Promise<VerificationRecord>;
  countVerificationsByUser(userId: string): Promise<number>;

  // Sensor events
  createSensorEvent(input: CreateSensorEventInput): Promise<SensorEventRecord>;
  listSensorEvents(limit?: number, status?: SensorEventStatus): Promise<SensorEventRecord[]>;
  getSensorEventById(eventId: string): Promise<SensorEventRecord | null>;
  findNearbySensorEvents(
    lat: number,
    lng: number,
    radiusMeters: number,
  ): Promise<SensorEventRecord[]>;
  updateSensorEventStatus(
    eventId: string,
    status: SensorEventStatus,
    hazardId?: string | null,
  ): Promise<SensorEventRecord | null>;
}
