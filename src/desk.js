// Front-desk day sheet and transaction-safe desk actions.
import { ApiError } from './http.js';
import { istMs, istParts, isValidDate, weekdayOf } from './ist.js';
import { getVenue, openHoursOf, makeSlotId } from './venues.js';
const hh = h => String(h).padStart(2,'0') + ':00';

export function bookingView(row) {
  return {id:row.id,ref:row.ref,slotId:row.slot_id,start:hh(row.hour),name:row.customer_name,
    phoneLast4:row.phone.slice(-4),source:row.source,amountPaise:row.amount_paise,
    paidPaise:row.paid_paise,duePaise:row.amount_paise-row.paid_paise,checkin:row.checkin};
}
export function daySheet(db, venueId, date) {
  const venue = getVenue(venueId);
  if (!venue) throw new ApiError(404,'NO_SUCH_VENUE','Unknown venue.');
  if (!isValidDate(date)) throw new ApiError(400,'INVALID_INPUT','Enter a real YYYY-MM-DD date.');
  const hours = openHoursOf(venue,date);
  const existing = new Map(db.prepare("SELECT * FROM bookings WHERE date = ? AND status = 'booked'").all(date).map(b => [b.slot_id,b]));
  const totals = {bookings:0,arrived:0,noShow:0,amountPaise:0,paidPaise:0,duePaise:0};
  const rows = hours.map(h => ({start:hh(h),end:hh(h+1),cells:venue.pitches.map(p => {
    const booking = existing.get(makeSlotId(p.id,date,h));
    if (!booking) return null;
    const b = bookingView(booking);
    totals.bookings++;
    if (b.checkin === 'arrived') totals.arrived++;
    if (b.checkin === 'no_show') totals.noShow++;
    for (const key of ['amountPaise','paidPaise','duePaise']) totals[key] += b[key];
    return b;
  })}));
  return {venue:{id:venue.id,name:venue.name},date,weekday:weekdayOf(date),closed:hours.length===0,pitches:venue.pitches,rows,totals};
}
function getBooking(db,id) {
  const row = db.prepare('SELECT * FROM bookings WHERE id = ?').get(id);
  if (!row) throw new ApiError(404,'NO_SUCH_BOOKING','Booking not found.');
  if (row.status === 'cancelled') throw new ApiError(409,'CANCELLED','This booking was cancelled.');
  return row;
}
function transact(db,work) {
  db.exec('BEGIN IMMEDIATE');
  try { const value = work(); db.exec('COMMIT'); return value; }
  catch (err) { db.exec('ROLLBACK'); throw err; }
}
export function setCheckin(db,id,body,now) {
  const status = body?.status;
  if (![null,'arrived','no_show'].includes(status)) throw new ApiError(400,'INVALID_INPUT','Choose a valid check-in state.');
  return transact(db,() => {
    const row = getBooking(db,id);
    if (istParts(now).date > row.date) throw new ApiError(422,'DAY_CLOSED','This booking day is over.');
    const start = istMs(row.date,row.hour);
    if ((status === 'arrived' && now < start-30*60000) || (status === 'no_show' && now < start+15*60000)) {
      throw new ApiError(422,'TOO_EARLY','It is too early to mark this status.');
    }
    db.prepare('UPDATE bookings SET checkin=?, checkin_at=? WHERE id=?').run(status,status===null?null:now,row.id);
    return bookingView(getBooking(db,id));
  });
}
export function addPayment(db,id,body,now) {
  const amount = body?.amountPaise, method = body?.method;
  if (!Number.isSafeInteger(amount) || amount <= 0 || !['cash','upi'].includes(method)) {
    throw new ApiError(400,'INVALID_INPUT','Enter a positive whole-paise amount and cash or UPI.');
  }
  return transact(db,() => {
    const row = getBooking(db,id);
    if (amount > row.amount_paise-row.paid_paise) throw new ApiError(422,'OVERPAY','Payment exceeds the amount due.');
    db.prepare('INSERT INTO desk_payments (booking_id,amount_paise,method,created_at) VALUES (?,?,?,?)').run(row.id,amount,method,now);
    db.prepare('UPDATE bookings SET paid_paise=paid_paise+? WHERE id=?').run(amount,row.id);
    return bookingView(getBooking(db,id));
  });
}
