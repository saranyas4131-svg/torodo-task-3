// The HTTP API. The contract is in docs/desk-rules.md section D6.
import { clock } from './clock.js';
import { readJson, sendJson } from './http.js';
import { addPayment, daySheet, setCheckin } from './desk.js';
import { venues } from './venues.js';

export function registerRoutes(router) {
  router.get('/api/health', ({ res }) => sendJson(res, 200, { ok: true }));

  router.get('/api/venues', ({ res }) => {
    sendJson(res, 200, { venues: venues.map((v) => ({ id: v.id, name: v.name, pitches: v.pitches })) });
  });

  router.get('/api/desk/day', ({ res, url, db }) => {
    sendJson(res, 200, daySheet(db, url.searchParams.get('venue') ?? '', url.searchParams.get('date') ?? ''));
  });

  router.post('/api/desk/bookings/:id/checkin', async ({ req, res, params, db }) => {
    const body = await readJson(req);
    sendJson(res, 200, setCheckin(db, params.id, body, clock.now()));
  });

  router.post('/api/desk/bookings/:id/payments', async ({ req, res, params, db }) => {
    const body = await readJson(req);
    sendJson(res, 201, addPayment(db, params.id, body, clock.now()));
  });
}
