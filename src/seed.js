// Loads the website's bookings (data/online-bookings.json) into the desk database.
// Safe to run many times: a booking whose ref is already there is skipped.
import { readFileSync } from 'node:fs';
import { clock } from './clock.js';

export function loadOnlineBookings() {
  return JSON.parse(readFileSync(new URL('../data/online-bookings.json', import.meta.url), 'utf8')).bookings;
}

export function seedOnlineBookings(db, bookings = loadOnlineBookings()) {
  const insert = db.prepare(
    `INSERT OR IGNORE INTO bookings
       (ref, slot_id, pitch_id, date, hour, customer_name, phone, amount_paise, paid_paise, source, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'online', ?)`,
  );
  let added = 0;
  db.exec('BEGIN');
  try {
    for (const b of bookings) {
      const m = /^(.+)-(\d{4}-\d{2}-\d{2})-(\d{2})$/.exec(b.slotId);
      const r = insert.run(b.ref, b.slotId, m[1], m[2], Number(m[3]), b.name, b.phone, b.amountPaise, b.paidPaise ?? 0,
        Date.parse(b.createdAt) || clock.now());
      added += Number(r.changes);
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return added;
}
