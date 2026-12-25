// Provided tests: reading register cells (docs/register-import-rules.md section 3).
// Do not change this file. Add your own tests in test/my-import.test.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isCancelled, parseDate, parsePaid, parsePitch, parseRecurrence, parseTimeRange } from '../src/register/parse.js';

test('3.1 dates: day first, every desk style', () => {
  assert.equal(parseDate('19/12/2026'), '2026-12-19');
  assert.equal(parseDate('19/12/26'), '2026-12-19');
  assert.equal(parseDate('9-1-2027'), '2027-01-09');
  assert.equal(parseDate('2026-12-19'), '2026-12-19');
  assert.equal(parseDate(' 19-Dec-26 '), '2026-12-19');
});

test('3.1 dates: month names, and the year when it is missing', () => {
  assert.equal(parseDate('19 Dec'), '2026-12-19');
  assert.equal(parseDate('Dec 19'), '2026-12-19');
  assert.equal(parseDate('2 jan'), '2027-01-02');
  assert.equal(parseDate('January 2'), '2027-01-02');
  assert.equal(parseDate('5 Dec 2027'), '2027-12-05');
});

test('3.1 dates that cannot be read give null', () => {
  for (const bad of ['31/11/2026', '12/28/2026', '30 Feb', '15 Mar', 'Sat', '', '19.12.2026', '2026/12/19']) {
    assert.equal(parseDate(bad), null, `"${bad}" should give null`);
  }
});

test('3.2 times: 12-hour ranges where only the end has am/pm', () => {
  assert.deepEqual(parseTimeRange('6-7 pm'), [18]);
  assert.deepEqual(parseTimeRange('7 to 9 PM'), [19, 20]);
  assert.deepEqual(parseTimeRange('6-8 am'), [6, 7]);
  assert.deepEqual(parseTimeRange('11-12 pm'), [11]);
  assert.deepEqual(parseTimeRange('10-1 pm'), [10, 11, 12]);
});

test('3.2 times: both ends marked, 24-hour clock, single times', () => {
  assert.deepEqual(parseTimeRange('6pm-7pm'), [18]);
  assert.deepEqual(parseTimeRange('11pm-12am'), [23]);
  assert.deepEqual(parseTimeRange('18:00-20:00'), [18, 19]);
  assert.deepEqual(parseTimeRange('7-8'), [7]);
  assert.deepEqual(parseTimeRange('6 pm'), [18]);
  assert.deepEqual(parseTimeRange('12 noon'), [12]);
});

test('3.2 times that cannot be read give null', () => {
  for (const bad of ['6:30-7:30 pm', '5-9 pm', '11-12 am', 'evening', '7-6 pm', '9pm-1am', '18:15-19:15', '13pm-14pm']) {
    assert.equal(parseTimeRange(bad), null, `"${bad}" should give null`);
  }
});

test('3.3 venue and court names', () => {
  assert.equal(parsePitch('VN', 'Box 1'), 'VN-C1');
  assert.equal(parsePitch('vijaynagar', 'box-2'), 'VN-C2');
  assert.equal(parsePitch('Vijay Nagar', 'Cricket 1'), 'VN-C1');
  assert.equal(parsePitch('Rau', 'FB'), 'RAU-F1');
  assert.equal(parsePitch('RAU', 'Cricket box'), 'RAU-C1');
  assert.equal(parsePitch('Palasia', ''), 'PL-F1');
  assert.equal(parsePitch('VN', ''), null);
  assert.equal(parsePitch('VN', 'Box 3'), null);
  assert.equal(parsePitch('Bhawarkua', 'Box 1'), null);
});

test('3.5 cancelled or moved away', () => {
  assert.equal(isCancelled('CXL - called on 8th'), true);
  assert.equal(isCancelled('Cancelled by customer'), true);
  assert.equal(isCancelled('shifted to 24 Dec'), true);
  assert.equal(isCancelled('shifted from 19th'), false);
  assert.equal(isCancelled('excellent group'), false);
  assert.equal(isCancelled(''), false);
});

test('3.6 repeating bookings', () => {
  assert.deepEqual(parseRecurrence('every Tue & Thu till 28 Jan'), { days: ['Tue', 'Thu'], until: '2027-01-28' });
  assert.deepEqual(parseRecurrence('EVERY SAT,SUN TILL 31/01/2027'), { days: ['Sat', 'Sun'], until: '2027-01-31' });
  assert.deepEqual(parseRecurrence('weekly Mon/Wed till 20 Jan'), { days: ['Mon', 'Wed'], until: '2027-01-20' });
  assert.deepEqual(parseRecurrence('every tues, thurs till 31 Dec'), { days: ['Tue', 'Thu'], until: '2026-12-31' });
  assert.deepEqual(parseRecurrence('every Mon and Wed till 27 Jan'), { days: ['Mon', 'Wed'], until: '2027-01-27' });
  assert.equal(parseRecurrence('regular group, very good'), null);
  assert.equal(parseRecurrence(''), null);
  assert.equal(parseRecurrence('every Thu till 31 Dec and'), 'BAD');
  assert.equal(parseRecurrence('every weekend'), 'BAD');
});

test('3.7 what was paid', () => {
  assert.deepEqual(parsePaid('Y'), { kind: 'full', paise: 0 });
  assert.deepEqual(parsePaid('PAID (UPI)'), { kind: 'full', paise: 0 });
  assert.deepEqual(parsePaid('adv 500'), { kind: 'advance', paise: 50000 });
  assert.deepEqual(parsePaid('advance 1,000'), { kind: 'advance', paise: 100000 });
  assert.deepEqual(parsePaid('₹300 adv'), { kind: 'advance', paise: 30000 });
  assert.deepEqual(parsePaid('pending'), { kind: 'none', paise: 0 });
  assert.deepEqual(parsePaid('not paid'), { kind: 'none', paise: 0 });
  assert.deepEqual(parsePaid(''), { kind: 'none', paise: 0 });
});
