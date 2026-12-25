// Provided tests: running the import again (docs/register-import-rules.md section 5).
// Do not change this file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { freshDb, SAMPLE_CSV } from './helpers.js';
import { importRegister } from '../src/register/importer.js';

const strip = (report) => report.map(({ rowNo, slotId, outcome, bookingRef }) => ({ rowNo, slotId, outcome, bookingRef }));
const count = (db) => db.prepare('SELECT COUNT(*) AS n FROM bookings').get().n;

test('importing the same file twice gives the same report and adds nothing the second time', () => {
  const { db } = freshDb();
  const first = strip(importRegister(db, SAMPLE_CSV));
  const n = count(db);
  const second = strip(importRegister(db, SAMPLE_CSV));
  assert.deepEqual(second, first);
  assert.equal(count(db), n);
});

test('a file with only the header row imports nothing', () => {
  const { db } = freshDb();
  const n = count(db);
  assert.deepEqual(importRegister(db, 'row_no,entered_at,entered_by,venue,date,time,court,customer,phone,amount,paid,notes\r\n'), []);
  assert.equal(count(db), n);
});
