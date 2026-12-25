-- Khelbaadi desk database, version 1.
-- Times are milliseconds since 1970 (UTC instants). Money is in paise. Dates are YYYY-MM-DD in IST.

CREATE TABLE bookings (
  id            INTEGER PRIMARY KEY,
  ref           TEXT NOT NULL UNIQUE,      -- KB-7QX2MD (website) or RG-0412-20261219-18 (register import)
  slot_id       TEXT NOT NULL,             -- VN-C1-2026-12-19-18
  pitch_id      TEXT NOT NULL,
  date          TEXT NOT NULL,
  hour          INTEGER NOT NULL CHECK (hour BETWEEN 0 AND 23),
  customer_name TEXT NOT NULL,
  phone         TEXT NOT NULL,             -- always 10 digits
  amount_paise  INTEGER NOT NULL CHECK (amount_paise > 0),
  paid_paise    INTEGER NOT NULL DEFAULT 0 CHECK (paid_paise >= 0),
  source        TEXT NOT NULL CHECK (source IN ('online', 'register', 'desk')),
  register_row  INTEGER,                   -- row_no in the register export, for source = 'register'
  status        TEXT NOT NULL DEFAULT 'booked' CHECK (status IN ('booked', 'cancelled')),
  checkin       TEXT CHECK (checkin IN ('arrived', 'no_show')),
  checkin_at    INTEGER,
  created_at    INTEGER NOT NULL,
  CHECK (paid_paise <= amount_paise)
);

-- At most one live booking per slot.
CREATE UNIQUE INDEX one_live_booking_per_slot ON bookings (slot_id) WHERE status = 'booked';
CREATE INDEX bookings_by_day ON bookings (date, pitch_id);

-- Every payment taken at the desk (cash or UPI), so the day's money can be checked later.
CREATE TABLE desk_payments (
  id            INTEGER PRIMARY KEY,
  booking_id    INTEGER NOT NULL REFERENCES bookings (id),
  amount_paise  INTEGER NOT NULL CHECK (amount_paise > 0),
  method        TEXT NOT NULL CHECK (method IN ('cash', 'upi')),
  created_at    INTEGER NOT NULL
);
