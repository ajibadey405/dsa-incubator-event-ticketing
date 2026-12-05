import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { InMemoryRepository } from '../src/repositories/memory.js';
import { createCheckinService } from '../src/services/checkinService.js';
import { signTicketToken } from '../src/lib/ticketToken.js';

process.env.TICKET_SIGNING_SECRET ||= 'build9-test-ticket-secret';

async function setupBooking(status = 'paid') {
  const repository = new InMemoryRepository();
  const event = await repository.createEvent({
    id: 'event-checkin', title: 'Check-in Event', city: 'Lagos', venue: 'Arena',
    startsAt: '2026-12-20T18:00:00Z', status: 'published'
  });
  const tier = await repository.addTier({ id: 'tier-checkin', eventId: event.id, name: 'General', price: 5000, capacity: 10, sold: 1 });
  const booking = await repository.createBooking({
    id: 'booking-checkin', eventId: event.id, tierId: tier.id, userId: 'attendee-1',
    quantity: 1, amountCents: 5000, status, reference: 'CHECKIN-1'
  });
  return { repository, event, tier, booking };
}

describe('Build 9 ticket check-in', () => {
  it('rejects forged ticket tokens', async () => {
    const { repository, event } = await setupBooking();
    const service = createCheckinService(repository);

    await assert.rejects(
      service.checkIn({ code: 'forged.token', staffUserId: 'staff-1', eventId: event.id }),
      (error) => error.code === 'INVALID'
    );
  });

  it('admits once and rejects a duplicate scan', async () => {
    const { repository, event } = await setupBooking();
    const service = createCheckinService(repository);
    const code = signTicketToken({ bookingReference: 'CHECKIN-1' });

    const first = await service.checkIn({ code, staffUserId: 'staff-1', eventId: event.id });
    assert.equal(first.admitted, true);

    await assert.rejects(
      service.checkIn({ code, staffUserId: 'staff-2', eventId: event.id }),
      (error) => error.code === 'DUPLICATE'
    );
  });

  it('rejects cancelled or refunded booking codes', async () => {
    for (const status of ['cancelled', 'refunded']) {
      const { repository, event } = await setupBooking(status);
      const service = createCheckinService(repository);
      const code = signTicketToken({ bookingReference: 'CHECKIN-1' });

      await assert.rejects(
        service.checkIn({ code, staffUserId: 'staff-1', eventId: event.id }),
        (error) => error.code === 'INVALID_TRANSITION'
      );
    }
  });

  it('rejects a ticket for a different event', async () => {
    const { repository, event } = await setupBooking();
    const service = createCheckinService(repository);
    const code = signTicketToken({ bookingReference: 'CHECKIN-1' });

    await assert.rejects(
      service.checkIn({ code, staffUserId: 'staff-1', eventId: 'different-event' }),
      (error) => error.code === 'FORBIDDEN'
    );
  });

  it('allows exactly one of two simultaneous scans', async () => {
    const { repository, event } = await setupBooking();
    const service = createCheckinService(repository);
    const code = signTicketToken({ bookingReference: 'CHECKIN-1' });

    const results = await Promise.allSettled([
      service.checkIn({ code, staffUserId: 'staff-1', eventId: event.id }),
      service.checkIn({ code, staffUserId: 'staff-2', eventId: event.id })
    ]);

    const admitted = results.filter((result) => result.status === 'fulfilled').length;
    const duplicates = results.filter((result) => result.status === 'rejected' && result.reason?.code === 'DUPLICATE').length;

    assert.equal(admitted, 1);
    assert.equal(duplicates, 1);
  });

  it('rejects wrong-role check-in attempts', async () => {
    const { repository, event } = await setupBooking();
    const service = createCheckinService(repository);
    const code = signTicketToken({ bookingReference: 'CHECKIN-1' });

    await assert.rejects(
      service.checkIn({ code, staffUserId: null, eventId: event.id }),
      (error) => error.code === 'UNAUTHENTICATED'
    );
  });
});
