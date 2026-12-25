# Front-desk day sheet: rules, version 1.0

Khelbaadi Turfs (fictional). The desk app runs on the desk laptop at each venue. It shows one
venue's bookings for one day, lets the desk mark players as arrived or no-show, and records money
taken at the desk. It is also printed every morning and pinned at the gate.

## D1. The day sheet

`GET /api/desk/day?venue=VN&date=2026-12-19`

- One row per **open hour** of the venue on that date (`openHoursOf()` in `src/venues.js`), from the
  first slot to the last. Each row has `start` and `end` (`"18:00"`, `"19:00"`; the late slot ends
  `"24:00"`).
- One cell per pitch of the venue, **in the order of `data/venues.json`**. A cell is the booking
  (rule D2) or `null` if the pitch is free at that hour.
- Only bookings with `status = 'booked'` appear. Cancelled bookings are never shown or counted.
- A closed day (Palasia on Mondays) gives `closed: true` and `rows: []`.
- `weekday` is `Mon`...`Sun` for the date in India.
- Unknown venue: `404 NO_SUCH_VENUE`. A date that is not a real `YYYY-MM-DD` date: `400 INVALID_INPUT`.

## D2. What the desk may see about a booking

The sheet is printed and left at the gate, so it must **never contain a full phone number**.

```json
{ "id": 17, "ref": "RG-0901-20261219-18", "slotId": "VN-C1-2026-12-19-18", "start": "18:00",
  "name": "Rohit", "phoneLast4": "1001", "source": "register",
  "amountPaise": 160000, "paidPaise": 160000, "duePaise": 0, "checkin": null }
```

`checkin` is `null`, `"arrived"` or `"no_show"`. No other fields.

## D3. Totals

`totals` = `{ bookings, arrived, noShow, amountPaise, paidPaise, duePaise }` over the bookings shown
on the sheet. `duePaise` = `amountPaise` - `paidPaise`.

## D4. Check-in

`POST /api/desk/bookings/:id/checkin` with `{ "status": "arrived" }`, `{ "status": "no_show" }` or
`{ "status": null }` (undo). Checks in this order:

1. `status` is one of those three: else `400 INVALID_INPUT`.
2. The booking exists: else `404 NO_SUCH_BOOKING`. It is not cancelled: else `409 CANCELLED`.
3. The booking's day is not over (today's date in India is not after the booking's date): else
   `422 DAY_CLOSED`.
4. `arrived` only from **30 minutes before** the slot starts; `no_show` only from **15 minutes after**
   it starts (players are often late). Too soon: `422 TOO_EARLY`. Undo (`null`) is allowed any time
   on the day.

Success: `200` with the booking (D2). Store the time of the check-in in `checkin_at`.

## D5. Money taken at the desk

`POST /api/desk/bookings/:id/payments` with `{ "amountPaise": 50000, "method": "cash" }`.

- `amountPaise` is a whole number above 0 and `method` is `cash` or `upi`: else `400 INVALID_INPUT`.
- Unknown booking `404 NO_SUCH_BOOKING`; cancelled `409 CANCELLED`.
- The total paid may never be more than the price: else `422 OVERPAY`, and nothing is saved.
- Save a row in `desk_payments` **and** add the amount to the booking's `paid_paise`, together
  (one transaction).
- Success: `201` with the booking (D2).

## D6. API summary

Every error has this shape: `{ "error": { "code": "TOO_EARLY", "message": "Text for people" } }`.

| Method and path | Success | Errors |
| --- | --- | --- |
| `GET /api/venues` | `200 {"venues":[{"id","name","pitches"}]}` | |
| `GET /api/desk/day?venue=&date=` | `200` day sheet (D1-D3) | `404 NO_SUCH_VENUE`, `400 INVALID_INPUT` |
| `POST /api/desk/bookings/:id/checkin` | `200` booking | `400 INVALID_INPUT`, `404 NO_SUCH_BOOKING`, `409 CANCELLED`, `422 DAY_CLOSED`, `422 TOO_EARLY` |
| `POST /api/desk/bookings/:id/payments` | `201` booking | `400 INVALID_INPUT`, `404 NO_SUCH_BOOKING`, `409 CANCELLED`, `422 OVERPAY` |

## D7. The page (`public/desk.html`)

- A venue picker and a date picker; the sheet loads for the chosen pair (and for `?venue=&date=` in the address).
- The six totals at the top, in rupees where they are money (`formatRupees()` in `public/format.js`).
- A table: one row per hour, one column per pitch. Each booking shows the name, "Phone ending 1234",
  a badge for the source (online / register / desk), amount, paid and **due**, the check-in state,
  and buttons: **Arrived**, **No-show**, **Undo** (only when checked in) and **Take payment** (only
  when something is due). A free cell says "free".
- When the server refuses an action, show its message; do not pretend it worked.
- **Print:** `desk.css` already has a print layout (A4 landscape, no buttons, no top bar). The
  printed sheet must fit the venue's day on one or two pages and keep the title with the venue,
  weekday and date.
