// Convert the register's documented formats; never guess an unknown value.
import { isValidDate } from '../ist.js';
export { normalisePhone } from '../phone.js';

const months = ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
const fullMonths = ['january','february','march','april','may','june','july','august','september','october','november','december'];
const tidy = (s) => typeof s === 'string' ? s.trim().toLowerCase() : '';
export function parseDate(text) {
  const s = tidy(text);
  let y, m, d, match;
  if ((match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s))) {
    [, y, m, d] = match;
  } else if ((match = /^(\d{1,2})([/-])(\d{1,2})\2(\d{2}|\d{4})$/.exec(s))) {
    [, d, , m, y] = match;
  } else {
    let month;
    if ((match = /^(\d{1,2})[ -]+([a-z]+)(?:[ -]+(\d{2}|\d{4}))?$/.exec(s))) {
      [, d, month, y] = match;
    } else if ((match = /^([a-z]+)[ -]+(\d{1,2})(?:[ -]+(\d{2}|\d{4}))?$/.exec(s))) {
      [, month, d, y] = match;
    } else return null;
    const index = month === 'sept' ? 8 : Math.max(months.indexOf(month), fullMonths.indexOf(month));
    if (index < 0) return null;
    m = index + 1;
    if (!y) {
      if (m === 12) y = '2026';
      else if (m === 1) y = '2027';
      else return null;
    }
  }
  if (String(y).length === 2) y = '20' + y;
  const date = [y, String(m).padStart(2,'0'), String(d).padStart(2,'0')].join('-');
  return isValidDate(date) ? date : null;
}

export function parseTimeRange(text) {
  const s = tidy(text).replace(/\bto\b|[–—]/g, '-').replace(/noon/g, 'pm');
  const parts = s.split('-').map(x => x.trim());
  if (parts.length > 2) return null;
  const values = parts.map(p => /^(\d{1,2})(?::00)?\s*(am|pm)?$/.exec(p));
  if (values.some(v => !v)) return null;
  const hour = (v, marker, end = false) => {
    const n = Number(v[1]);
    if (!marker) return n >= 0 && n <= (end ? 24 : 23) ? n : NaN;
    if (n < 1 || n > 12) return NaN;
    if (marker === 'am' && n === 12 && end) return 24;
    return n % 12 + (marker === 'pm' ? 12 : 0);
  };
  const [a,b] = values;
  let start = hour(a, a[2] || b?.[2]);
  let end = b ? hour(b, b[2] || a[2], true) : start + 1;
  if (b && !a[2] && b[2] && start >= end) start = hour(a, b[2] === 'am' ? 'pm' : 'am');
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end > 24 || end <= start || end - start > 3) return null;
  return Array.from({length: end - start}, (_, i) => start + i);
}

const key = (s) => tidy(s).replace(/[\s._-]/g, '');
const pitchNames = {
  'VN-C1': ['box1','b1','c1','cricket1','cricketbox1'],
  'VN-C2': ['box2','b2','c2','cricket2','cricketbox2'],
  'RAU-C1': ['cricket','box','c1','cricketbox','boxcricket'],
  'RAU-F1': ['football','fb','futsal','5s','5aside','f1'],
  'PL-F1': ['','rooftop','terrace','football','f1','fb'],
};
export function parsePitch(venueText, courtText) {
  const venue = {vn:'VN', vijaynagar:'VN', rau:'RAU', pl:'PL', palasia:'PL'}[key(venueText)];
  return Object.keys(pitchNames).find(p => p.startsWith(venue + '-') && pitchNames[p].includes(key(courtText))) ?? null;
}
export function isCancelled(notes) {
  return /\bcancel\w*\b|\bcxl\b|\bshifted\s+to\b/i.test(tidy(notes));
}
const weekdays = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
export function parseRecurrence(notes) {
  const s = tidy(notes);
  if (!/\b(?:every|weekly)\b/.test(s)) return null;
  const match = /\b(?:every|weekly)\b\s+(.+?)\s+till\s+(.+)$/.exec(s);
  if (!match) return 'BAD';
  const rawDays = match[1].replace(/\band\b/g, ' ').split(/[\s,&/]+/).filter(Boolean);
  const days = rawDays.map(d => d.length >= 3 ? weekdays.find(w => w.toLowerCase().startsWith(d))?.slice(0,3) : undefined);
  const until = parseDate(match[2]);
  return days.length && days.every(Boolean) && until ? {days:[...new Set(days)], until} : 'BAD';
}
export function parsePaid(text) {
  const s = tidy(text);
  const amount = '(?:₹|rs\\.?\\s*)?\\s*(\\d[\\d,]*(?:\\.\\d{1,2})?)';
  const match = new RegExp('\\badv(?:ance)?\\b\\s*' + amount).exec(s)
    || new RegExp(amount + '\\s*\\badv(?:ance)?\\b').exec(s);
  if (match) {
    const paise = Math.round(Number(match[1].replace(/,/g,''))*100);
    if (Number.isSafeInteger(paise)) return {kind:'advance',paise};
  }
  if (/^(?:y|yes|paid|full|done)\b/.test(s)) return {kind:'full',paise:0};
  return {kind:'none',paise:0};
}
