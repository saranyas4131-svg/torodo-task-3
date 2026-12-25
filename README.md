# Task 3: Data Import and Front-Desk Day Sheet

This Node.js and SQLite project reads the 42-row fictional desk register, which contains 32 distinct date strings in four documented date-style families and seven venue spellings, including an unknown venue. 
Run `node tools/read-sample.js` to see all 42 sample records and their inconsistent spellings. 
Run `npm run import -- data/register-sample.csv` to standardise venue and court identifiers, dates, times and phone numbers, expand repeating bookings, and save eligible slots in SQLite. 
The sample has 12 unreadable rows (4 bad dates, 3 bad times, 3 unknown pitches and 2 invalid phones), listed with reasons in [output/sample-unread-rows.csv](output/sample-unread-rows.csv), while 19 source rows produce 30 imported one-hour slots; the other 11 rows are readable or cancelled but do not create bookings. 
Run the same import command again to verify that it adds no duplicates; the report includes conflicts, cancellations, closed and past slots as well as imports. 
Run `npm run demo` and open [the day sheet at localhost:3000](http://localhost:3000/desk.html?venue=VN&date=2026-12-19) to select a venue and date, see bookings sorted by time and view only the last four digits of phone numbers. 
Run `npm test` to verify the parser, database import, deduplication and day-sheet API; all 26 starter tests pass.

## Quick start on Windows (VS Code PowerShell)

Node.js 22.13 or newer is required; no npm install is needed.

```powershell
node tools/read-sample.js
npm.cmd test
npm.cmd run import -- data/register-sample.csv
npm.cmd run import -- data/register-sample.csv
npm.cmd run demo
```

Open http://localhost:3000/desk.html?venue=VN&date=2026-12-19 and save your own screenshot in `docs/day-sheet-VN-2026-12-19.png` for the submission. The local database files are intentionally excluded from GitHub by .gitignore.

## Reports

- [Sample import report](output/register-sample-report.csv)
- [Sample unread rows](output/sample-unread-rows.csv)
- [Sample import summary](output/register-sample-summary.txt)
- [Full register import report](output/import-report.csv) and [summary](output/import-summary.txt) (additional verification)

The full export can optionally be imported into a fresh database with `npm run import -- data/register-export.csv --fresh`. This replaces the local demo database, so only use it for the fictional training data.
