-- SpeedBump Map: Demo Seed Data (PostgreSQL + PostGIS)
-- All hazards here are explicitly marked is_demo = TRUE so they are never
-- confused with verified real-world crowd-sourced reports.
-- Demo passwords should be created via the server seed routine using scrypt hashing.

INSERT INTO hazards (
  hazard_id, hazard_type, latitude, longitude, severity, description,
  verification_status, source, is_demo, confidence_score, created_at
) VALUES
  ('11111111-1111-4111-8111-111111111101', 'pothole', 12.9718, 77.5948, 'High',
   '[DEMO] Deep pothole in right lane near MG Road metro junction. Causes sharp wheel drop.',
   'Verified', 'manual', TRUE, 0.91, NOW() - INTERVAL '3 days'),
  ('11111111-1111-4111-8111-111111111102', 'speed_bump', 12.9752, 77.5989, 'Medium',
   '[DEMO] Unmarked wide speed bump near park entrance; faded paint and no warning sign.',
   'Verified', 'sensor', TRUE, 0.86, NOW() - INTERVAL '5 days'),
  ('11111111-1111-4111-8111-111111111103', 'damaged_road', 12.9681, 77.6012, 'High',
   '[DEMO] Crumbling asphalt strip after utility trench repair spanning 15 meters.',
   'Pending', 'manual', TRUE, 0.52, NOW() - INTERVAL '1 day'),
  ('11111111-1111-4111-8111-111111111104', 'uneven_surface', 12.9788, 77.5904, 'Low',
   '[DEMO] Mild rutting and manhole height mismatch on inner lane.',
   'Pending', 'sensor', TRUE, 0.48, NOW() - INTERVAL '18 hours'),
  ('11111111-1111-4111-8111-111111111105', 'pothole', 12.9649, 77.5920, 'Medium',
   '[DEMO] Cluster of two water-filled potholes after rain.',
   'Resolved', 'manual', TRUE, 0.95, NOW() - INTERVAL '9 days'),
  ('11111111-1111-4111-8111-111111111106', 'other', 12.9735, 77.6056, 'High',
   '[DEMO] Collapsed storm-drain grate edge projecting above road level.',
   'Verified', 'manual', TRUE, 0.89, NOW() - INTERVAL '2 days')
ON CONFLICT (hazard_id) DO NOTHING;
