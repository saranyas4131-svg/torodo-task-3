// Provided tests: the front-desk day sheet API (docs/desk-rules.md).
// These tests put bookings straight into the database, so they work even before your importer does.
// Do not change this file.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { addBooking, startDesk } from './helpers.js';

let app;
const ids = {};
before(async () => {
  app = await startDesk('2026-12-19T12:00:00+05:30');
  ids.rohit = addBooking(app.db, { ref: 'RG-0901-20261219-18', slotId: 'VN-C1-2026-12-19-18', name: 'Rohit', phone: '9826011001', amountPaise: 160000, paidPaise: 160000, registerRow: 901 });
  ids.aditi = addBooking(app.db, { ref: 'RG-0902-20261219-18', slotId: 'VN-C2-2026-12-19-18', name: 'Aditi (office team)', phone: '9826011002', amountPaise: 160000, paidPaise: 50000, registerRow: 902 });
  ids.yash = addBooking(app.db, { ref: 'RG-0905-20261219-23', slotId: 'VN-C1-2026-12-19-23', name: 'Yash (night group)', phone: '9826011005', amountPaise: 120000, paidPaise: 120000, registerRow: 905 });
  ids.gone = addBooking(app.db, { ref: 'RG-0922-20261219-21', slotId: 'VN-C2-2026-12-19-21', name: 'Kabir', phone: '9826011022', amountPaise: 160000, status: 'cancelled', registerRow: 922 });
});
after(async () => { await app.close(); });

const day = async () => (await app.get('/api/desk/day?venue=VN&date=2026-12-19')).body;
const rowAt = (d, start) => d.rows.find((r) => r.start === start);

test('D1 Vijay Nagar on Saturday 19 Dec: 18 hourly rows and 2 pitch columns', async () => {
  const d = await day();
  assert.equal(d.venue.id, 'VN');
  assert.equal(d.weekday, 'Sat');
  assert.equal(d.closed, false);
  assert.deepEqual(d.pitches.map((p) => p.id), ['VN-C1', 'VN-C2']);
  assert.equal(d.rows.length, 18);
  assert.equal(d.rows[0].start, '06:00');
  assert.equal(d.rows.at(-1).start, '23:00');
  assert.equal(d.rows.at(-1).end, '24:00');
  assert.ok(d.rows.every((r) => r.cells.length === 2));
});

test('D1 cells hold the booking, or null when the pitch is free; cancelled bookings are not shown', async () => {
  const d = await day();
  const six = rowAt(d, '18:00');
  assert.equal(six.cells[0].name, 'Rohit');
  assert.equal(six.cells[0].source, 'register');
  assert.equal(six.cells[0].ref, 'RG-0901-20261219-18');
  assert.equal(six.cells[1].duePaise, 110000);
  assert.equal(rowAt(d, '20:00').cells[1].source, 'online');
  assert.equal(rowAt(d, '20:00').cells[1].name, 'Gurpreet');
  assert.equal(rowAt(d, '21:00').cells[1], null);
  assert.equal(rowAt(d, '06:00').cells[0], null);
});

test('D2 the day sheet never contains a full phone number', async () => {
  const res = await app.get('/api/desk/day?venue=VN&date=2026-12-19');
  assert.doesNotMatch(res.text, /\d{10}/);
  assert.doesNotMatch(res.text, /"phone"/);
  assert.equal(rowAt(res.body, '18:00').cells[0].phoneLast4, '1001');
  assert.equal(rowAt(res.body, '19:00').cells[0].phoneLast4, '1004');
});

test('D3 totals for the day', async () => {
  const d = await day();
  assert.deepEqual(d.totals, { bookings: 5, arrived: 0, noShow: 0, amountPaise: 760000, paidPaise: 330000, duePaise: 430000 });
});

test('D1 a closed day and bad requests', async () => {
  const closed = await app.get('/api/desk/day?venue=PL&date=2026-12-21');
  assert.equal(closed.status, 200);
  assert.equal(closed.body.closed, true);
  assert.deepEqual(closed.body.rows, []);
  assert.equal((await app.get('/api/desk/day?venue=XX&date=2026-12-19')).body.error.code, 'NO_SUCH_VENUE');
  const bad = await app.get('/api/desk/day?venue=VN&date=19-12-2026');
  assert.equal(bad.status, 400);
  assert.equal(bad.body.error.code, 'INVALID_INPUT');
});

test('D4 arrived: from 30 minutes before the start', async () => {
  app.setNow('2026-12-19T17:29:59+05:30');
  let res = await app.post(`/api/desk/bookings/${ids.rohit}/checkin`, { status: 'arrived' });
  assert.equal(res.status, 422);
  assert.equal(res.body.error.code, 'TOO_EARLY');
  app.setNow('2026-12-19T17:30:00+05:30');
  res = await app.post(`/api/desk/bookings/${ids.rohit}/checkin`, { status: 'arrived' });
  assert.equal(res.status, 200);
  assert.equal(res.body.checkin, 'arrived');
  assert.equal((await day()).totals.arrived, 1);
});

test('D4 no-show: from 15 minutes after the start; undo with null', async () => {
  app.setNow('2026-12-19T18:14:59+05:30');
  let res = await app.post(`/api/desk/bookings/${ids.aditi}/checkin`, { status: 'no_show' });
  assert.equal(res.body.error.code, 'TOO_EARLY');
  app.setNow('2026-12-19T18:15:00+05:30');
  res = await app.post(`/api/desk/bookings/${ids.aditi}/checkin`, { status: 'no_show' });
  assert.equal(res.body.checkin, 'no_show');
  res = await app.post(`/api/desk/bookings/${ids.aditi}/checkin`, { status: null });
  assert.equal(res.status, 200);
  assert.equal(res.body.checkin, null);
});

test('D4 the day is closed after midnight; unknown, cancelled and bad requests', async () => {
  app.setNow('2026-12-20T00:00:00+05:30');
  assert.equal((await app.post(`/api/desk/bookings/${ids.yash}/checkin`, { status: 'arrived' })).body.error.code, 'DAY_CLOSED');
  app.setNow('2026-12-19T23:40:00+05:30');
  assert.equal((await app.post(`/api/desk/bookings/${ids.yash}/checkin`, { status: 'arrived' })).status, 200);
  assert.equal((await app.post('/api/desk/bookings/99999/checkin', { status: 'arrived' })).body.error.code, 'NO_SUCH_BOOKING');
  assert.equal((await app.post(`/api/desk/bookings/${ids.gone}/checkin`, { status: 'arrived' })).body.error.code, 'CANCELLED');
  const bad = await app.post(`/api/desk/bookings/${ids.yash}/checkin`, { status: 'late' });
  assert.equal(bad.status, 400);
  assert.equal(bad.body.error.code, 'INVALID_INPUT');
});

test('D5 payments at the desk: recorded, never more than is due', async () => {
  app.setNow('2026-12-19T18:20:00+05:30');
  let res = await app.post(`/api/desk/bookings/${ids.aditi}/payments`, { amountPaise: 50000, method: 'cash' });
  assert.equal(res.status, 201);
  assert.equal(res.body.paidPaise, 100000);
  assert.equal(res.body.duePaise, 60000);
  res = await app.post(`/api/desk/bookings/${ids.aditi}/payments`, { amountPaise: 60001, method: 'upi' });
  assert.equal(res.status, 422);
  assert.equal(res.body.error.code, 'OVERPAY');
  for (const body of [{ amountPaise: 0, method: 'cash' }, { amountPaise: 100.5, method: 'cash' }, { amountPaise: 100, method: 'card' }]) {
    assert.equal((await app.post(`/api/desk/bookings/${ids.aditi}/payments`, body)).status, 400);
  }
  assert.equal(app.db.prepare('SELECT COUNT(*) AS n FROM desk_payments').get().n, 1);
  assert.equal((await day()).totals.paidPaise, 380000);
});
