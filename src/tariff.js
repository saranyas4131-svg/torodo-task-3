// Winter 2026-27 tariff from data/tariff.json. Prices are in paise.
import { readFileSync } from 'node:fs';
import { weekdayOf } from './ist.js';
import { getPitch } from './venues.js';

const tariff = JSON.parse(readFileSync(new URL('../data/tariff.json', import.meta.url), 'utf8'));
const surchargeDates = new Set(tariff.surchargeDates);

/** Price in paise of the one-hour slot on pitchId starting at `hour` (IST) on `date`. */
export function priceFor(pitchId, date, hour) {
  const pitch = getPitch(pitchId);
  if (!pitch) throw new Error(`Unknown pitch ${pitchId}`);
  const band = tariff.bands.find((b) => hour >= b.from && hour < b.to);
  if (!band) throw new Error(`No tariff band for hour ${hour}`);
  let price = tariff.pricesPaise[pitch.sport][band.name];
  if (tariff.surchargeWeekdays.includes(weekdayOf(date)) || surchargeDates.has(date)) price += tariff.surchargePaise;
  return price;
}
