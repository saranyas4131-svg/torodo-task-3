// Provided tests: importing the 42-row sample register (docs/register-import-rules.md).
// Do not change this file. Add your own tests in test/my-import.test.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { freshDb, SAMPLE_CSV, SAMPLE_EXPECTED } from './helpers.js';
import { importRegister } from '../src/register/importer.js';

const strip = (report) => report.map(({ rowNo, slotId, outcome, bookingRef }) => ({ rowNo, slotId, outcome, bookingRef }));
const booking = (db, ref) => db.prepare('SELECT * FROM bookings WHERE ref = ?').get(ref);

test('the sample report matches data/register-sample.expected.csv line by line', () => {
  const { db } = freshDb();
  const report = strip(importRegister(db, SAMPLE_CSV));
  for (let i = 0; i < Math.max(report.length, SAMPLE_EXPECTED.length); i++) {
    assert.deepEqual(report[i], SAMPLE_EXPECTED[i], `report line ${i + 1} (row ${SAMPLE_EXPECTED[i]?.rowNo ?? report[i]?.rowNo})`);
  }
});

test('every IMPORTED line has its booking in the database, and nothing else was added', () => {
  const { db } = freshDb();
  const before = db.prepare('SELECT COUNT(*) AS n FROM bookings').get().n;
  const report = importRegister(db, SAMPLE_CSV);
  const imported = report.filter((l) => l.outcome === 'IMPORTED');
  for (const l of imported) assert.ok(booking(db, l.bookingRef), `${l.bookingRef} is missing`);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM bookings').get().n, before + imported.length);
  assert.equal(db.prepare(`SELECT COUNT(*) AS n FROM bookings WHERE source = 'register'`).get().n, imported.length);
});

test('imported bookings store the tariff price, 10-digit phones and the trimmed name', () => {
  const { db } = freshDb();
  importRegister(db, SAMPLE_CSV);
  const b = booking(db, 'RG-0901-20261219-18');
  assert.equal(b.amount_paise, 160000);
  assert.equal(b.phone, '9826011001');
  assert.equal(b.customer_name, 'Rohit');
  assert.equal(b.register_row, 901);
  assert.equal(booking(db, 'RG-0929-20261226-11').amount_paise, 100000);
  assert.equal(booking(db, 'RG-0938-20261225-18').amount_paise, 180000);
  assert.equal(booking(db, 'RG-0924-20261216-06').amount_paise, 70000);
});

test('4.4 money already paid: full, advance on the first slot, capped advance, repeats unpaid', () => {
  const { db } = freshDb();
  importRegister(db, SAMPLE_CSV);
  assert.equal(booking(db, 'RG-0901-20261219-18').paid_paise, 160000);
  assert.equal(booking(db, 'RG-0902-20261219-18').paid_paise, 50000);
  assert.equal(booking(db, 'RG-0902-20261219-19').paid_paise, 0);
  assert.equal(booking(db, 'RG-0911-20261220-19').paid_paise, 100000);
  assert.equal(booking(db, 'RG-0911-20261220-20').paid_paise, 0);
  assert.equal(booking(db, 'RG-0937-20261228-18').paid_paise, 140000);
  assert.equal(booking(db, 'RG-0924-20261216-06').paid_paise, 0);
});
