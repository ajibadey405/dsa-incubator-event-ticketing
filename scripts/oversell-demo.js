import { newId, newReference } from '../src/domain/ids.js';
import { createBookingService } from '../src/services/bookingService.js';
import { SQLiteRepository } from '../src/repositories/sqlite.js';

const repository = new SQLiteRepository();
const bookingService = createBookingService(repository);

const eventId = 'evt-oversell-demo';
const tierId = 'tier-oversell-demo';

repository.db.prepare('DELETE FROM bookings').run();
repository.db.prepare('DELETE FROM ticket_tiers').run();
repository.db.prepare('DELETE FROM events').run();

repository.db.prepare(
  'INSERT INTO events (id, title, city, venue, starts_at, status) VALUES (?, ?, ?, ?, ?, ?)'
).run(eventId, 'Oversell Test', 'Lagos', 'Arena', '2026-12-31T18:00:00Z', 'published');

repository.db.prepare(
  'INSERT INTO ticket_tiers (id, event_id, name, price, capacity, sold) VALUES (?, ?, ?, ?, ?, ?)'
).run(tierId, eventId, 'Last Seat', 3500, 1, 0);

const attempts = Array.from({ length: 50 }, (_, index) => {
  const userId = `user-${index}`;
  return bookingService.createBooking({
    eventId,
    tierId,
    userId,
    quantity: 1,
  });
});

const results = await Promise.allSettled(attempts);
const successCount = results.filter((result) => result.status === 'fulfilled').length;
const failCount = results.filter((result) => result.status === 'rejected').length;

console.log({ successCount, failCount });
console.log('sold:', repository.db.prepare('SELECT sold FROM ticket_tiers WHERE id = ?').get(tierId).sold);

const total = repository.db.prepare('SELECT COUNT(*) AS count FROM bookings').get().count;
console.log('bookings:', total);
