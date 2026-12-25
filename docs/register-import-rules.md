# Moving the desk register into the system: import rules, version 1.0

Khelbaadi Turfs (fictional). Owner sign-off: 13 December 2026.
These rules are the specification for `importRegister()`. When the code and this document disagree,
this document is right.

## 1. Why we are doing this

Until now each venue's desk wrote phone and walk-in bookings in a shared Google Sheet, the **desk
register**. From **15 December 2026** (go-live) the desk will use the new desk app instead, and the
website has been taking bookings since 8 December. Every register booking from 15 December onwards
must be moved into the desk database, **without** double-booking a slot that the website has already
sold. Anything the import cannot handle goes into a report, so the desk staff can fix the sheet or
call the customer.

## 2. The export file

`data/register-export.csv` is the Google Sheet exported as CSV (UTF-8, comma-separated, quotes
around cells that contain commas). One row is one booking as a desk person typed it.

| Column | Meaning |
| --- | --- |
| `row_no` | The row's number in the sheet (1, 2, 3...). Unique. |
| `entered_at` | When the row was typed, from the sheet's form: `YYYY-MM-DD HH:MM:SS` (IST). |
| `entered_by` | Who typed it (`vn.desk1`, `rau.desk`, `owner`...). Not used by the import. |
| `venue` | `VN`, `Vijay Nagar`, `RAU`, `Rau`, `PL`, `Palasia`... (rule 3.3). |
| `date` | The day of the booking, in the desk's own style (rule 3.1). |
| `time` | The hours booked, in the desk's own style (rule 3.2). |
| `court` | Which pitch (rule 3.3). |
| `customer` | Name or group name. Store it with spaces trimmed; if blank, store `(no name)`. |
| `phone` | The customer's mobile number (rule 3.4). |
| `amount` | What the desk wrote down as the price. **Not used** (rule 3.8). |
| `paid` | What the customer has already paid (rule 3.7). |
| `notes` | Free text. May say the booking was cancelled (3.5) or repeats every week (3.6). |

`data/register-sample.csv` has 42 made-up rows (901 to 942) that cover every rule, and
`data/register-sample.expected.csv` is the correct report for it.

## 3. Reading the cells

Ignore upper/lower case and spaces at the start or end of every cell.

### 3.1 Dates

| Style | Example | Means |
| --- | --- | --- |
| day/month/year, `/` or `-`, 4- or 2-digit year | `19/12/2026`, `19-12-26`, `9-1-2027` | 19 Dec 2026, 19 Dec 2026, 9 Jan 2027 |
| ISO | `2026-12-19` | 19 Dec 2026 |
| day and month name, optional year | `19 Dec`, `19-Dec-26`, `5 December 2027` | |
| month name and day, optional year | `Dec 19`, `January 2` | |

- Number dates are **always day first** (`12/28/2026` cannot be read: there is no month 28).
- A 2-digit year means 20xx.
- Month names: `jan`/`january` ... `dec`/`december`, also `sept`.
- **No year written:** December means **2026** and January means **2027**. Any other month without a
  year cannot be read.
- The date must exist (`31/11/2026` and `30 Feb` cannot be read).
- Anything else (`Sat`, `19.12.2026`, `2026/12/19`) cannot be read.

### 3.2 Times

Slots are whole hours. A time cell gives a start and an end, or just a start (then the booking is
one hour). Before reading: treat `to` and the dashes `-`, `–`, `—` as the same separator, ignore
spaces around it, and read `noon` as `pm` (`12 noon` = `12pm`).

- Each side is an hour, optionally with `:00`, optionally with `am`/`pm`. Minutes other than
  `:00` cannot be read (`6:30-7:30 pm`).
- **No am/pm anywhere:** the 24-hour clock. `18-19` = 18:00-19:00, `7-8` = 07:00-08:00.
- **am/pm on both sides:** read each side. `12am` as the **end** means midnight (24:00);
  as the start it means 00:00. `12pm` is noon.
- **am/pm only at the end:** the end uses it. The start uses the same am/pm, unless that would make
  the start the same as or later than the end; then the start uses the other one.
  `6-7 pm` = 18-19, `11-12 pm` = 11-12, `10-1 pm` = 10-13, `6-8 am` = 6-8.
- **am/pm only at the start:** the end uses the same one.
- With am/pm, an hour must be 1 to 12.
- The start must be before the end, the end at most 24:00, and a booking at most **3 hours** long.
  So `11-12 am` (11:00 to midnight, 13 hours), `5-9 pm` (4 hours), `9pm-1am` and `7-6 pm` cannot be read.
- The result is the list of start hours: `18:00-20:00` gives 18 and 19.

### 3.3 Venue and court

Compare without case, spaces, dots, hyphens or underscores (`Box-1`, `box 1` and `BOX1` are the same).

| Venue cell | Venue | Court cell | Pitch |
| --- | --- | --- | --- |
| `vn`, `vijaynagar` | VN | `box1`, `b1`, `c1`, `cricket1`, `cricketbox1` | `VN-C1` |
| | | `box2`, `b2`, `c2`, `cricket2`, `cricketbox2` | `VN-C2` |
| `rau` | RAU | `cricket`, `box`, `c1`, `cricketbox`, `boxcricket` | `RAU-C1` |
| | | `football`, `fb`, `futsal`, `5s`, `5aside`, `f1` | `RAU-F1` |
| `pl`, `palasia` | PL | blank, `rooftop`, `terrace`, `football`, `f1`, `fb` | `PL-F1` |

Anything else, including a blank court at Vijay Nagar (it has two boxes), cannot be matched.

### 3.4 Phone

Exactly the website's rule: remove spaces and hyphens; remove a leading `+91`, or `91` if 12 digits
are left, or `0` if 11 digits are left; what remains must be 10 digits starting with 6, 7, 8 or 9.
Store the 10 digits. `src/phone.js` already does this.

### 3.5 Cancelled

The row is cancelled if its notes contain, as whole words, `cancel` / `cancelled` / `cancellation`
(any word starting with `cancel`), `cxl`, or the words `shifted to` (the booking moved away from
this row). **`shifted from` is not a cancellation**: that is the row the booking moved to.

### 3.6 Repeating bookings

Academies and leagues book the same hours every week. Their notes contain `every` or `weekly`,
then one or more weekdays, then `till`, then a date in any style of rule 3.1:
`every Tue & Thu till 28 Jan`, `EVERY SAT,SUN TILL 31/01/2027`, `weekly Mon/Wed till 20 Jan`.

- Weekdays may be separated by spaces, commas, `&`, `/` or the word `and`.
- A weekday is any start of its English name of at least 3 letters: `tue`, `tues`, `thur`, `thurs`,
  `sunday`...
- The booking happens on **every listed weekday from the row's date to the `till` date, both
  included**. The row's own date does not have to be one of the weekdays.
- If the notes contain `every` or `weekly` but the rest cannot be read (an unknown word among the
  days, no `till`, or a `till` date that cannot be read), the row is `BAD_DATE`. So is a repeat
  that gives no dates at all.

### 3.7 Paid

| Cell | Means |
| --- | --- |
| blank, `n`, `no`, `pending`, `not paid`, `unpaid`, `-` | nothing paid |
| contains `adv` or `advance` next to an amount: `adv 500`, `advance 1,000`, `₹300 adv`, `adv Rs.500` | an advance of that many **rupees** |
| starts with `y`, `yes`, `paid`, `full` or `done`: `Y`, `paid`, `PAID (UPI)` | paid in full |
| anything else | nothing paid |

### 3.8 Amount

The `amount` column is not used. Desks wrote old prices, totals for several hours, or nothing.
Every imported slot is priced from the winter tariff with `priceFor()` in `src/tariff.js`.

## 4. Deciding what happens to each row

### 4.1 Order

Handle the rows in order of `entered_at` (earliest first); if two rows have the same `entered_at`,
the smaller `row_no` first. **This is not the file order.** Sometimes a desk typed a row into the
sheet days later, but the form time shows when the customer actually booked. The customer who
booked first keeps the slot.

### 4.2 Row checks, in this order (stop at the first one that applies)

| Outcome | When |
| --- | --- |
| `CANCELLED` | rule 3.5 |
| `BAD_DATE` | the date cannot be read, or the repeat cannot be read or gives no dates (3.1, 3.6) |
| `BAD_TIME` | the time cannot be read (3.2) |
| `UNKNOWN_PITCH` | the venue or court cannot be matched (3.3) |
| `NEEDS_PHONE` | the phone is blank or not a valid mobile number (3.4) |

A row-level outcome gives **one** report line with an empty `slot_id`.

### 4.3 Slot checks

Otherwise the row gives one slot for each date (one date, or every date of the repeat) and each start
hour. Handle them by date, then by hour, and give **each slot its own** report line. For each slot,
in this order:

| Outcome | When | `booking_ref` in the report |
| --- | --- | --- |
| `PAST` | the date is before 15 December 2026 | empty |
| `CLOSED` | the venue is not open for that hour on that date (`openHoursOf()` in `src/venues.js`) | empty |
| `IMPORTED` | the slot is already held by **this row's own** booking (an earlier run, rule 5) | this row's ref |
| `DUPLICATE` | the slot is already booked (website or register) by the **same phone number** | the existing booking |
| `CONFLICT_ONLINE` | the slot is already booked **on the website** by another number. The website always wins. | the website booking |
| `CONFLICT_REGISTER` | the slot is already taken by an earlier register row with another number | that row's booking |
| `IMPORTED` | otherwise: create the booking | the new ref |

### 4.4 Money

- `amount_paise`: the tariff price of that slot (3.8).
- `paid_paise` for a row that is **not** repeating:
  - paid in full: every imported slot of the row is fully paid;
  - an advance: it pays the row's imported slots in slot order, each up to its price, until it is
    used up. Anything left over is ignored. (`adv 500` on a 2-hour row pays Rs 500 on the first
    imported slot only.)
  - nothing paid: 0.
- Repeating rows: `paid_paise` is always 0. Academies pay monthly at the desk, not per slot.

### 4.5 The booking row

`ref` = `RG-` + the row number with 4 digits + `-` + the date without dashes + `-` + the hour with 2
digits, for example `RG-0412-20261219-18` (`refFor()` in `src/register/importer.js`).
`source` = `register`, `register_row` = the row number, `phone` = the 10 digits, `customer_name`
as in section 2.

## 5. Running the import again; all or nothing

- Desks will export and import again if they fix rows. Importing the same file twice must give
  **exactly the same report** and must not add anything the second time. That is why the outcome for
  a slot that this row already imported is `IMPORTED` again.
- The whole import runs inside **one transaction**. If anything goes wrong half-way, nothing is
  written.

## 6. The report

`tools/import-register.js` writes the report and the summary from the list that `importRegister()`
returns. The list is sorted by `row_no`; within a row, the lines are in the order of rule 4.3.
Each entry is `{ rowNo, slotId, outcome, bookingRef, note }`. `note` is free text for the desk
(for example "call the customer"); nobody checks it automatically.
