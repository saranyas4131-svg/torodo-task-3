// Test helpers. The tests deliberately run in the America/Los_Angeles time zone:
// the desk app must give the same answers on any computer.
process.env.TZ = 'America/Los_Angeles';
import { readFileSync } from 'node:fs';

const { createApp } = await import('../src/app.js');
const { clock } = await import('../src/clock.js');
const { seedOnlineBookings } = await import('../src/seed.js');
const { parseCsv } = await import('../src/csv.js');

export const SAMPLE_CSV = readFileSync(new URL('../data/register-sample.csv', import.meta.url), 'utf8');
export const SAMPLE_EXPECTED = parseCsv(readFileSync(new URL('../data/register-sample.expected.csv', import.meta.url), 'utf8'))
  .map((r) => ({ rowNo: Number(r.row_no), slotId: r.slot_id, outcome: r.outcome, bookingRef: r.booking_ref }));

/** A fresh in-memory database with the website's bookings loaded. */
export function freshDb(nowIso = '2026-12-14T22:00:00+05:30') {
  clock.setFake(Date.parse(nowIso));
  const app = createApp({ dbPath: ':memory:' });
  seedOnlineBookings(app.db);
  return app;
}

/** Adds one booking straight into the database (used by the desk tests). Returns its id. */
export function addBooking(db, b) {
  const m = /^(.+)-(\d{4}-\d{2}-\d{2})-(\d{2})$/.exec(b.slotId);
  const r = db.prepare(
    `INSERT INTO bookings (ref, slot_id, pitch_id, date, hour, customer_name, phone, amount_paise, paid_paise,
                           source, register_row, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
  ).run(b.ref, b.slotId, m[1], m[2], Number(m[3]), b.name, b.phone, b.amountPaise, b.paidPaise ?? 0,
    b.source ?? 'register', b.registerRow ?? null, b.status ?? 'booked');
  return Number(r.lastInsertRowid);
}

/** Starts the HTTP server on a free port with a fake clock. */
export async function startDesk(nowIso) {
  const app = freshDb(nowIso);
  await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${app.server.address().port}`;
  async function call(method, path, body) {
    const res = await fetch(base + path, {
      method,
      headers: body === undefined ? {} : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    return { status: res.status, text, body: text ? JSON.parse(text) : null };
  }
  return {
    db: app.db,
    setNow: (iso) => clock.setFake(Date.parse(iso)),
    get: (path) => call('GET', path),
    post: (path, body) => call('POST', path, body),
    close: () => new Promise((resolve) => { app.server.closeAllConnections(); app.server.close(() => resolve()); }),
  };
}
