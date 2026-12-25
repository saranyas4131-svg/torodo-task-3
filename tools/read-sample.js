// Step 1–2: inspect the whole fictional sample CSV with its supplied CSV reader.
import { readFileSync } from 'node:fs';
import { parseCsv } from '../src/csv.js';
const rows = parseCsv(readFileSync(new URL('../data/register-sample.csv',import.meta.url),'utf8'));
console.table(rows);
console.log('Rows:', rows.length);
console.log('Distinct date strings:', new Set(rows.map(r=>r.date.trim())).size);
console.log('Distinct venue strings:', [...new Set(rows.map(r=>r.venue.trim()))].sort().join(', '));
