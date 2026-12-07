import { config } from './config.js';
import { createApp } from './http/app.js';
import { SQLiteRepository } from './repositories/sqlite.js';
import { createClock } from './lib/clock.js';
import { createWaitlistService } from './services/waitlistService.js';
import { runMaintenance } from './jobs/maintenance.js';

const clock = createClock();
const repository = new SQLiteRepository();

const seededEventCount = repository.db.prepare(
  "SELECT COUNT(*) AS count FROM events WHERE id LIKE 'dsa-ng-%'"
).get().count;

if (seededEventCount === 0) {
  await import('../scripts/seed.js');
}

const app = createApp({ repository });
const waitlistService = createWaitlistService(repository, clock);

setInterval(() => {
  runMaintenance({
    repository,
    waitlistService,
    holdTimeMs: 10 * 60 * 1000,
    nowMilliseconds: clock.nowMilliseconds()
  }).catch(() => {});
}, 30 * 1000);

app.listen(config.port, () => {
  console.log(`Server listening on http://localhost:${config.port}`);
});
