// Starts the Khelbaadi desk app on http://localhost:3000 (or $PORT).
// Run `npm run import -- data/register-export.csv` first, so the database has bookings.
//   npm start      real time
//   npm run demo   time starts at Saturday 19 Dec 2026, 18:20 in India
import { createApp } from './src/app.js';
import { clock } from './src/clock.js';

const nowArg = process.argv.find((a) => a.startsWith('--now='));
if (nowArg) {
  const ms = Date.parse(nowArg.slice('--now='.length));
  if (!Number.isFinite(ms)) {
    console.error('Could not read --now. Use a form like --now=2026-12-19T18:20:00+05:30');
    process.exit(2);
  }
  clock.startAt(ms);
}

const port = Number(process.env.PORT) || 3000;
const { server } = createApp({ dbPath: process.env.KB_DB || 'khelbaadi-desk.db' });
// The desk app is for the desk computer only: listen on this computer, not the network.
server.listen(port, '127.0.0.1', () => {
  console.log(`Khelbaadi desk is running on http://localhost:${port}/desk.html`);
  if (nowArg) console.log(`Demo clock started at ${nowArg.slice('--now='.length)}`);
});
