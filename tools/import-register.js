// Imports a desk register export into the desk database and writes the report.
//
//   npm run import -- data/register-export.csv            (adds to khelbaadi-desk.db)
//   npm run import -- data/register-export.csv --fresh    (starts from an empty database)
//   npm run import -- data/register-sample.csv --db=sample.db --fresh
//
// Steps: open the database, load the website's bookings (data/online-bookings.json),
// run importRegister() from src/register/importer.js, then write
//   output/import-report.csv    one line per report entry
//   output/import-summary.txt   the counts and money totals (printed too)
// You do not need to change this file.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { openDb } from '../src/db.js';
import { csvCell, parseCsv } from '../src/csv.js';
import { seedOnlineBookings } from '../src/seed.js';
import { importRegister, OUTCOMES } from '../src/register/importer.js';

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--'));
if (!file) {
  console.error('Usage: npm run import -- data/register-export.csv [--fresh] [--db=khelbaadi-desk.db]');
  process.exit(2);
}
const dbPath = (args.find((a) => a.startsWith('--db=')) ?? '--db=khelbaadi-desk.db').slice(5);
if (args.includes('--fresh')) for (const f of [dbPath, `${dbPath}-wal`, `${dbPath}-shm`]) if (existsSync(f)) rmSync(f);

const text = readFileSync(file, 'utf8');
const db = openDb(dbPath);
seedOnlineBookings(db);
const report = importRegister(db, text);

const rupees = (paise) => `₹${new Intl.NumberFormat('en-IN').format(Math.floor(paise / 100))}${paise % 100 ? `.${String(paise % 100).padStart(2, '0')}` : ''}`;
const counts = Object.fromEntries(OUTCOMES.map((o) => [o, 0]));
let value = 0;
let paid = 0;
const getBooking = db.prepare('SELECT amount_paise, paid_paise FROM bookings WHERE ref = ?');
for (const line of report) {
  if (!(line.outcome in counts)) throw new Error(`Unknown outcome ${line.outcome} for row ${line.rowNo}`);
  counts[line.outcome] += 1;
  if (line.outcome === 'IMPORTED') {
    const b = getBooking.get(line.bookingRef);
    if (!b) throw new Error(`Row ${line.rowNo}: booking ${line.bookingRef} is not in the database`);
    value += b.amount_paise;
    paid += b.paid_paise;
  }
}
const summary = [
  'Khelbaadi register import',
  `register rows ${parseCsv(text).length}`,
  `report lines ${report.length}`,
  ...OUTCOMES.map((o) => `${o} ${counts[o]}`),
  `imported value ${rupees(value)}`,
  `paid before import ${rupees(paid)}`,
].join('\n') + '\n';

const base = path.basename(file, '.csv') === 'register-export' ? 'import' : path.basename(file, '.csv');
mkdirSync('output', { recursive: true });
writeFileSync(path.join('output', `${base}-report.csv`),
  ['row_no,slot_id,outcome,booking_ref,note', ...report.map((l) => [l.rowNo, l.slotId, l.outcome, l.bookingRef, l.note ?? ''].map(csvCell).join(','))].join('\n') + '\n');
writeFileSync(path.join('output', `${base}-summary.txt`), summary);
process.stdout.write(summary);
console.log(`\nWrote output/${base}-report.csv and output/${base}-summary.txt (database: ${dbPath})`);
