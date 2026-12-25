// YOUR tests. Add at least 6 tests here for rules the provided tests do not cover.
// Name each test after the rule it checks, for example "4.2 PAST beats CLOSED".
//
// Ideas: a repeat whose first date is not one of its weekdays; a repeat that crosses
// into January; '12-1 pm'; a phone written as '91 98260 11001'; a register row that
// clashes with a website booking made by the same number; DUPLICATE versus
// CONFLICT_REGISTER when two rows have the same entered_at; the late 23:00 slot on a
// Friday; a payment that makes the due amount exactly 0.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseDate } from '../src/register/parse.js';

test('example: 3.1 a two-digit year means 20xx', () => {
  assert.equal(parseDate('01/01/27'), '2027-01-01');
});
