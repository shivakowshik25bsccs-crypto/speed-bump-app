import type { HazardType, Severity, VerificationStatus, HazardSource } from './types.js';

export interface SeedHazardSpec {
  hazard_id: string;
  hazard_type: HazardType;
  latitude: number;
  longitude: number;
  severity: Severity;
  description: string;
  verification_status: VerificationStatus;
  source: HazardSource;
  confidence_score: number;
  daysAgo: number;
  confirmations: number;
}

export const DEMO_USERS = {
  driver: {
    user_id: '00000000-0000-4000-8000-000000000001',
    name: 'Aarav Sharma',
    email: 'driver@speedbumpmap.demo',
    password: 'Password123!',
    role: 'driver' as const,
  },
  driver2: {
    user_id: '00000000-0000-4000-8000-000000000002',
    name: 'Priya Nair',
    email: 'priya@speedbumpmap.demo',
    password: 'Password123!',
    role: 'driver' as const,
  },
  admin: {
    user_id: '00000000-0000-4000-8000-000000000009',
    name: 'Municipal Inspector',
    email: 'admin@speedbumpmap.demo',
    password: 'AdminPassword123!',
    role: 'admin' as const,
  },
};

export const DEMO_HAZARDS: SeedHazardSpec[] = [
  {
    hazard_id: '11111111-1111-4111-8111-111111111101',
    hazard_type: 'pothole',
    latitude: 12.9718,
    longitude: 77.5948,
    severity: 'High',
    description:
      'Deep pothole in right lane near MG Road metro junction. Causes sharp wheel drop at 30+ km/h.',
    verification_status: 'Verified',
    source: 'manual',
    confidence_score: 0.91,
    daysAgo: 2,
    confirmations: 2,
  },
  {
    hazard_id: '11111111-1111-4111-8111-111111111102',
    hazard_type: 'speed_bump',
    latitude: 12.9752,
    longitude: 77.5989,
    severity: 'Medium',
    description:
      'Unmarked wide speed bump near park entrance; faded paint and no advance warning signage.',
    verification_status: 'Verified',
    source: 'sensor',
    confidence_score: 0.86,
    daysAgo: 4,
    confirmations: 2,
  },
  {
    hazard_id: '11111111-1111-4111-8111-111111111103',
    hazard_type: 'damaged_road',
    latitude: 12.9681,
    longitude: 77.6012,
    severity: 'High',
    description:
      'Crumbling asphalt strip after utility trench repair spanning roughly 15 meters across both lanes.',
    verification_status: 'Pending',
    source: 'manual',
    confidence_score: 0.56,
    daysAgo: 1,
    confirmations: 1,
  },
  {
    hazard_id: '11111111-1111-4111-8111-111111111104',
    hazard_type: 'uneven_surface',
    latitude: 12.9788,
    longitude: 77.5904,
    severity: 'Low',
    description:
      'Mild rutting and sunken manhole cover height mismatch on the inner curb lane.',
    verification_status: 'Pending',
    source: 'sensor',
    confidence_score: 0.48,
    daysAgo: 1,
    confirmations: 0,
  },
  {
    hazard_id: '11111111-1111-4111-8111-111111111105',
    hazard_type: 'pothole',
    latitude: 12.9649,
    longitude: 77.592,
    severity: 'Medium',
    description:
      'Cluster of two water-filled potholes after rain; patched with cold-mix asphalt.',
    verification_status: 'Resolved',
    source: 'manual',
    confidence_score: 0.94,
    daysAgo: 9,
    confirmations: 1,
  },
  {
    hazard_id: '11111111-1111-4111-8111-111111111106',
    hazard_type: 'other',
    latitude: 12.9735,
    longitude: 77.6056,
    severity: 'High',
    description:
      'Collapsed storm-drain grate edge projecting 5 cm above road surface near bus bay.',
    verification_status: 'Verified',
    source: 'manual',
    confidence_score: 0.89,
    daysAgo: 3,
    confirmations: 2,
  },
  {
    hazard_id: '11111111-1111-4111-8111-111111111107',
    hazard_type: 'speed_bump',
    latitude: 12.9702,
    longitude: 77.5876,
    severity: 'High',
    description:
      'Steep concrete speed breaker outside school gate with missing reflective strips.',
    verification_status: 'Verified',
    source: 'sensor',
    confidence_score: 0.88,
    daysAgo: 5,
    confirmations: 2,
  },
  {
    hazard_id: '11111111-1111-4111-8111-111111111108',
    hazard_type: 'damaged_road',
    latitude: 12.9665,
    longitude: 77.5974,
    severity: 'Medium',
    description:
      'Loose gravel and fractured shoulder along turning arc toward Residency Road.',
    verification_status: 'Pending',
    source: 'manual',
    confidence_score: 0.45,
    daysAgo: 0,
    confirmations: 0,
  },
  {
    hazard_id: '11111111-1111-4111-8111-111111111109',
    hazard_type: 'pothole',
    latitude: 12.9768,
    longitude: 77.6031,
    severity: 'High',
    description:
      'Wide pothole at pedestrian crossing creating swerving hazard for two-wheelers.',
    verification_status: 'Pending',
    source: 'manual',
    confidence_score: 0.61,
    daysAgo: 1,
    confirmations: 1,
  },
  {
    hazard_id: '11111111-1111-4111-8111-111111111110',
    hazard_type: 'uneven_surface',
    latitude: 12.9628,
    longitude: 77.6025,
    severity: 'Medium',
    description:
      'Undulating pavement patches causing strong vertical oscillation at moderate speed.',
    verification_status: 'Resolved',
    source: 'sensor',
    confidence_score: 0.82,
    daysAgo: 12,
    confirmations: 1,
  },
];
