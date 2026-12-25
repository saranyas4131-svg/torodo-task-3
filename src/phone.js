// Indian mobile numbers (the same rule as the website). Returns 10 digits or null.
export function normalisePhone(raw) {
  if (typeof raw !== 'string') return null;
  let s = raw.trim().replace(/[ -]/g, '');
  if (s.startsWith('+91')) s = s.slice(3);
  else if (s.length === 12 && s.startsWith('91')) s = s.slice(2);
  else if (s.length === 11 && s.startsWith('0')) s = s.slice(1);
  return /^[6-9]\d{9}$/.test(s) ? s : null;
}
