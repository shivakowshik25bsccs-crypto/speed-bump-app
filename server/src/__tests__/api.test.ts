import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../app.js';
import { createDatabase } from '../db/index.js';
import type { DatabaseAdapter } from '../db/types.js';

describe('SpeedBump Map API', () => {
  let db: DatabaseAdapter;
  let server: Server;
  let baseUrl: string;
  let driverToken = '';
  let secondUserToken = '';
  let adminToken = '';
  let createdHazardId = '';

  before(async () => {
    db = await createDatabase({
      mode: 'sqlite',
      sqlitePath: ':memory:',
      seedDemoData: true,
    });
    const app = createApp(db);
    await new Promise<void>((resolve) => {
      server = app.listen(0, () => {
        const addr = server.address();
        if (addr && typeof addr === 'object') {
          baseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });
  });

  after(async () => {
    server?.close();
    await db?.close();
  });

  it('reports health and seeded demo hazards', async () => {
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const health = (await healthRes.json()) as { status: string; database: string };
    assert.equal(health.status, 'ok');
    assert.equal(health.database, 'sqlite-fallback');

    const hazardsRes = await fetch(`${baseUrl}/api/hazards`);
    assert.equal(hazardsRes.status, 200);
    const data = (await hazardsRes.json()) as { hazards: Array<{ is_demo: boolean }> };
    assert.ok(data.hazards.length >= 6);
    assert.ok(data.hazards.every((h) => h.is_demo === true));
  });

  it('registers users, logs in, and rejects bad passwords', async () => {
    const reg = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Test Driver One',
        email: 'test1@example.com',
        password: 'StrongPassword1!',
      }),
    });
    assert.equal(reg.status, 201);
    const regData = (await reg.json()) as { token: string; user: { role: string } };
    assert.equal(regData.user.role, 'driver');
    driverToken = regData.token;

    const reg2 = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Test Driver Two',
        email: 'test2@example.com',
        password: 'StrongPassword2!',
      }),
    });
    assert.equal(reg2.status, 201);
    secondUserToken = ((await reg2.json()) as { token: string }).token;

    const badLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'test1@example.com', password: 'wrong' }),
    });
    assert.equal(badLogin.status, 401);

    const adminLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'admin@speedbumpmap.demo',
        password: 'AdminPassword123!',
      }),
    });
    assert.equal(adminLogin.status, 200);
    adminToken = ((await adminLogin.json()) as { token: string }).token;
  });

  it('creates a hazard, detects duplicates nearby, and hides reporter PII', async () => {
    const unauth = await fetch(`${baseUrl}/api/hazards`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        hazard_type: 'pothole',
        latitude: 12.99,
        longitude: 77.61,
        severity: 'High',
      }),
    });
    assert.equal(unauth.status, 401);

    const createRes = await fetch(`${baseUrl}/api/hazards`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${driverToken}`,
      },
      body: JSON.stringify({
        hazard_type: 'pothole',
        latitude: 12.9901,
        longitude: 77.6101,
        severity: 'High',
        description: 'Sharp crater near bus stop',
      }),
    });
    assert.equal(createRes.status, 201);
    const created = (await createRes.json()) as {
      hazard: { hazard_id: string; is_demo: boolean; reporter_label: string; email?: string };
    };
    createdHazardId = created.hazard.hazard_id;
    assert.equal(created.hazard.is_demo, false);
    assert.equal(created.hazard.email, undefined);
    assert.equal(created.hazard.reporter_label, 'Test D.');

    // Duplicate within 35m should return 409
    const dupRes = await fetch(`${baseUrl}/api/hazards`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${secondUserToken}`,
      },
      body: JSON.stringify({
        hazard_type: 'pothole',
        latitude: 12.99012,
        longitude: 77.61012,
        severity: 'Medium',
        description: 'Same crater',
      }),
    });
    assert.equal(dupRes.status, 409);
  });

  it('verifies hazards with multiple independent confirmations', async () => {
    const v1 = await fetch(`${baseUrl}/api/hazards/${createdHazardId}/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${driverToken}`,
      },
      body: JSON.stringify({ verification_status: 'Confirmed', comment: 'Still there' }),
    });
    assert.equal(v1.status, 200);
    const j1 = (await v1.json()) as { hazard: { verification_status: string } };
    assert.equal(j1.hazard.verification_status, 'Pending');

    const v2 = await fetch(`${baseUrl}/api/hazards/${createdHazardId}/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${secondUserToken}`,
      },
      body: JSON.stringify({ verification_status: 'Confirmed', comment: 'Confirmed too' }),
    });
    assert.equal(v2.status, 200);
    const j2 = (await v2.json()) as {
      hazard: { verification_status: string; confirmations: number };
    };
    assert.equal(j2.hazard.verification_status, 'Verified');
    assert.equal(j2.hazard.confirmations, 2);
  });

  it('filters weak sensor noise and queues valid impact events for review', async () => {
    const noiseRes = await fetch(`${baseUrl}/api/sensors/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        latitude: 12.98,
        longitude: 77.6,
        peak_accel: 1.1,
        detection_confidence: 0.1,
        suggested_type: 'pothole',
        acceleration_data: { samples: [0.2, 1.1, 0.3] },
      }),
    });
    assert.equal(noiseRes.status, 202);
    const noiseJson = (await noiseRes.json()) as { accepted: boolean };
    assert.equal(noiseJson.accepted, false);

    const validRes = await fetch(`${baseUrl}/api/sensors/events`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${driverToken}`,
      },
      body: JSON.stringify({
        latitude: 12.985,
        longitude: 77.605,
        peak_accel: 6.4,
        detection_confidence: 0.72,
        suggested_type: 'speed_bump',
        acceleration_data: { samples: [0.3, 4.1, 6.4, -3.2, 0.5] },
        gyroscope_data: { alpha: 0.4, beta: 2.1, gamma: 0.6 },
      }),
    });
    assert.equal(validRes.status, 201);
    const validJson = (await validRes.json()) as { accepted: boolean; event: { status: string } };
    assert.equal(validJson.accepted, true);
    assert.equal(validJson.event.status, 'pending_review');
  });

  it('protects admin routes and exports valid CSV and PDF reports', async () => {
    const driverForbidden = await fetch(`${baseUrl}/api/admin/summary`, {
      headers: { Authorization: `Bearer ${driverToken}` },
    });
    assert.equal(driverForbidden.status, 403);

    const summaryRes = await fetch(`${baseUrl}/api/admin/summary`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(summaryRes.status, 200);
    const summary = (await summaryRes.json()) as { kpis: { total: number } };
    assert.ok(summary.kpis.total >= 7);

    const csvRes = await fetch(`${baseUrl}/api/admin/export/csv`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(csvRes.status, 200);
    const csvText = await csvRes.text();
    assert.ok(csvText.startsWith('hazard_id,hazard_type,severity'));

    const pdfRes = await fetch(`${baseUrl}/api/admin/export/pdf`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(pdfRes.status, 200);
    const pdfBuf = Buffer.from(await pdfRes.arrayBuffer());
    assert.equal(pdfBuf.subarray(0, 5).toString('ascii'), '%PDF-');
  });
});
