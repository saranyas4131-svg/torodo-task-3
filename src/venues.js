// Venue and pitch data from data/venues.json.
import { readFileSync } from 'node:fs';
import { isValidDate, weekdayOf } from './ist.js';

const raw = JSON.parse(readFileSync(new URL('../data/venues.json', import.meta.url), 'utf8'));

export const venues = raw.venues;

const venueIndex = new Map(venues.map((v) => [v.id, v]));
const pitchIndex = new Map();
for (const venue of venues) {
  for (const pitch of venue.pitches) pitchIndex.set(pitch.id, { ...pitch, venue });
}

/** The venue with this id, or null. */
export function getVenue(id) {
  return venueIndex.get(id) ?? null;
}

/** The pitch with this id (with its venue attached), or null. */
export function getPitch(id) {
  return pitchIndex.get(id) ?? null;
}

/** Start hours (IST) of the one-hour slots a venue has on a date. [] if closed or not a real date. */
export function openHoursOf(venue, date) {
  if (!isValidDate(date)) return [];
  const day = weekdayOf(date);
  if (venue.closedDays.includes(day)) return [];
  const open = Number(venue.opens.slice(0, 2));
  let close = Number(venue.closes.slice(0, 2));
  if (venue.lateClose && venue.lateClose.days.includes(day)) close = Number(venue.lateClose.closes.slice(0, 2));
  const hours = [];
  for (let h = open; h < close; h++) hours.push(h);
  return hours;
}

export function makeSlotId(pitchId, date, hour) {
  return `${pitchId}-${date}-${String(hour).padStart(2, '0')}`;
}
