// Imports the desk register into the bookings table. Rules: docs/register-import-rules.md.
import { clock } from '../clock.js';
import { parseCsv } from '../csv.js';
import { weekdayOf } from '../ist.js';
import { priceFor } from '../tariff.js';
import { getPitch, makeSlotId, openHoursOf } from '../venues.js';
import { isCancelled, normalisePhone, parseDate, parsePaid, parsePitch, parseRecurrence, parseTimeRange } from './parse.js';

export const GO_LIVE = '2026-12-15';
export const OUTCOMES = ['IMPORTED', 'DUPLICATE', 'CONFLICT_ONLINE', 'CONFLICT_REGISTER', 'PAST', 'CLOSED',
  'CANCELLED', 'BAD_DATE', 'BAD_TIME', 'UNKNOWN_PITCH', 'NEEDS_PHONE'];

/** Booking reference for a slot imported from a register row: RG-0412-20261219-18 (rule 4.5). */
export function refFor(rowNo, slotId) {
  const m = /^(.+)-(\d{4})-(\d{2})-(\d{2})-(\d{2})$/.exec(slotId);
  return `RG-${String(rowNo).padStart(4, '0')}-${m[2]}${m[3]}${m[4]}-${m[5]}`;
}

/** '2026-12-31' plus 1 day -> '2027-01-01'. */
export function addDays(date, n) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/**
 * Imports the register CSV text and returns the report: one entry per line of
 * output/import-report.csv, sorted by row number (rule 6):
 *   { rowNo: 901, slotId: 'VN-C1-2026-12-19-18', outcome: 'IMPORTED', bookingRef: 'RG-0901-20261219-18', note: '' }
 * A row-level outcome (CANCELLED, BAD_DATE, ...) has slotId '' and bookingRef ''.
 *
 * Plan (sections 4 and 5 of the rules):
 *   1. parseCsv(csvText) gives one object per row, keyed by the column names.
 *   2. Start a transaction (all-or-nothing). Load every live booking already in the
 *      database (website bookings, and register bookings from an earlier run).
 *   3. Go through the rows in the order of rule 4.1 (not the file order!).
 *   4. Row checks (rule 4.2), then each slot of the row in date and hour order (rule 4.3).
 *   5. Insert IMPORTED slots with the tariff price and the money already paid (rule 4.4).
 *   6. Commit, then return the report sorted by row number.
 */
export function importRegister(db, csvText) {
  const rows = parseCsv(csvText).sort((a,b) => a.entered_at.localeCompare(b.entered_at) || Number(a.row_no)-Number(b.row_no));
  const report = [];
  const entry = (rowNo, outcome, note, slotId = '', bookingRef = '') => report.push({rowNo, slotId, outcome, bookingRef, note});
  const reasons = {CANCELLED:'Cancelled or moved', BAD_DATE:'Unreadable date or recurrence', BAD_TIME:'Unreadable or invalid time range', UNKNOWN_PITCH:'Unknown venue or court', NEEDS_PHONE:'Invalid or missing phone'};
  db.exec('BEGIN IMMEDIATE');
  try {
    const live = new Map(db.prepare("SELECT * FROM bookings WHERE status = 'booked'").all().map(b => [b.slot_id,b]));
    const insert = db.prepare(`INSERT INTO bookings (ref,slot_id,pitch_id,date,hour,customer_name,phone,amount_paise,paid_paise,source,register_row,created_at)
      VALUES (?,?,?,?,?,?,?,?,?,'register',?,?)`);
    for (const row of rows) {
      const rowNo = Number(row.row_no);
      const reject = outcome => entry(rowNo,outcome,reasons[outcome]);
      if (isCancelled(row.notes)) { reject('CANCELLED'); continue; }
      const date = parseDate(row.date);
      const repeat = parseRecurrence(row.notes);
      if (!date || repeat === 'BAD') { reject('BAD_DATE'); continue; }
      const dates = [];
      if (repeat) {
        for (let d = date; d <= repeat.until; d = addDays(d,1)) {
          if (repeat.days.includes(weekdayOf(d))) dates.push(d);
        }
      } else dates.push(date);
      if (!dates.length) { reject('BAD_DATE'); continue; }
      const hours = parseTimeRange(row.time);
      if (!hours) { reject('BAD_TIME'); continue; }
      const pitchId = parsePitch(row.venue,row.court);
      if (!pitchId) { reject('UNKNOWN_PITCH'); continue; }
      const phone = normalisePhone(row.phone);
      if (!phone) { reject('NEEDS_PHONE'); continue; }
      const pitch = getPitch(pitchId);
      const payment = parsePaid(row.paid);
      let advance = repeat ? 0 : payment.paise;
      for (const d of dates) for (const h of hours) {
        const slotId = makeSlotId(pitchId,d,h);
        const record = (outcome,note,ref='') => entry(rowNo,outcome,note,slotId,ref);
        if (d < GO_LIVE) { record('PAST','Before go-live'); continue; }
        if (!openHoursOf(pitch.venue,d).includes(h)) { record('CLOSED','Venue closed at this hour'); continue; }
        const ref = refFor(rowNo,slotId);
        const existing = live.get(slotId);
        const price = priceFor(pitchId,d,h);
        const paid = repeat ? 0 : payment.kind === 'full' ? price : Math.min(advance,price);
        if (existing) {
          if (existing.ref === ref && existing.source === 'register') {
            advance -= Math.min(advance,price);
            record('IMPORTED','',ref);
          } else if (existing.phone === phone) record('DUPLICATE','Same customer already booked',existing.ref);
          else record(existing.source === 'online' ? 'CONFLICT_ONLINE' : 'CONFLICT_REGISTER','Slot already booked',existing.ref);
          continue;
        }
        const createdAt = Date.parse(row.entered_at.replace(' ','T') + '+05:30');
        insert.run(ref,slotId,pitchId,d,h,row.customer.trim() || '(no name)',phone,price,paid,rowNo,Number.isFinite(createdAt) ? createdAt : clock.now());
        advance -= Math.min(advance,price);
        live.set(slotId,{ref,phone,source:'register'});
        record('IMPORTED','',ref);
      }
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return report.sort((a,b) => a.rowNo-b.rowNo);
}
