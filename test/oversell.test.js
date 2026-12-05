import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { createBookingService } from '../src/services/bookingService.js';
import { SQLiteRepository } from '../src/repositories/sqlite.js';

async function runOversellScenario() {
  const repository = new SQLiteRepository();
  const service = createBookingService(repository);

  repository.db.prepare('DELETE FROM bookings').run();
  repository.db.prepare('DELETE FROM ticket_tiers').run();
  repository.db.prepare('DELETE FROM events').run();

  repository.db.prepare(
    'INSERT INTO events (id, title, city, venue, starts_at, status) VALUES (?, ?, ?, ?, ?, ?)'
  ).run('evt-oversell', 'Oversell Event', 'Ibadan', 'Main Hall', '2026-12-10T18:00:00Z', 'published');

  repository.db.prepare(
    'INSERT INTO ticket_tiers (id, event_id, name, price, capacity, sold) VALUES (?, ?, ?, ?, ?, ?)'
  ).run('tier-oversell', 'evt-oversell', 'Final Ticket', 2500, 1, 0);

  const attempts = Array.from({ length: 50 }, (_, index) =>
    service.createBooking({ eventId: 'evt-oversell', tierId: 'tier-oversell', userId: `user-${index}`, quantity: 1 })
  );

  const results = await Promise.allSettled(attempts);
  const successful = results.filter((result) => result.status === 'fulfilled').length;
  const soldOut = results.filter((result) => result.status === 'rejected' && result.reason?.code === 'SOLD_OUT').length;
  const tier = repository.db.prepare('SELECT sold, capacity FROM ticket_tiers WHERE id = ?').get('tier-oversell');

  return { successful, soldOut, tier };
}

describe('Build 5 oversell protection', () => {
  it('allows exactly one booking when 50 people race for the last seat', async () => {
    const { successful, soldOut, tier } = await runOversellScenario();

    assert.equal(successful, 1);
    assert.equal(soldOut, 49);
    assert.equal(tier.sold, 1);
    assert.equal(tier.capacity, 1);
  });

  it('persists the sold count and rejects capacity CHECK violations', async () => {
    const repository = new SQLiteRepository();

    repository.db.prepare('DELETE FROM bookings').run();
    repository.db.prepare('DELETE FROM ticket_tiers').run();
    repository.db.prepare('DELETE FROM events').run();

    repository.db.prepare(
      'INSERT INTO events (id, title, city, venue, starts_at, status) VALUES (?, ?, ?, ?, ?, ?)'
    ).run('evt-persistence', 'Persistence Event', 'Lagos', 'Main Hall', '2026-12-15T18:00:00Z', 'published');

    repository.db.prepare(
      'INSERT INTO ticket_tiers (id, event_id, name, price, capacity, sold) VALUES (?, ?, ?, ?, ?, ?)'
    ).run('tier-persistence', 'evt-persistence', 'General', 2000, 2, 1);

    const reopenedRepository = new SQLiteRepository();
    const persistedTier = reopenedRepository.db.prepare(
      'SELECT sold, capacity FROM ticket_tiers WHERE id = ?'
    ).get('tier-persistence');

    assert.equal(persistedTier.sold, 1);
    assert.equal(persistedTier.capacity, 2);

    assert.throws(
      () => repository.db.prepare(
        'UPDATE ticket_tiers SET sold = 3 WHERE id = ?'
      ).run('tier-persistence'),
      /CHECK constraint failed/
    );
  });
});
