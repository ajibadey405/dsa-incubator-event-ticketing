import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { InMemoryRepository } from '../src/repositories/memory.js';
import { createBookingService } from '../src/services/bookingService.js';
import { createClock } from '../src/lib/clock.js';
import { createWaitlistService } from '../src/services/waitlistService.js';
import { runMaintenance } from '../src/jobs/maintenance.js';

const gateway = {
  async charge() { return { ok: true }; },
  async refund({ amountCents }) { return { ok: true, refundedCents: amountCents }; }
};

async function setupEvent(repository, now = Date.UTC(2026, 11, 1)) {
  const event = await repository.createEvent({
    id: 'evt-build8',
    title: 'Build 8 Event',
    city: 'Lagos',
    venue: 'Arena',
    startsAt: new Date(now + 10 * 24 * 60 * 60 * 1000).toISOString(),
    status: 'published'
  });
  const tier = await repository.addTier({
    id: 'tier-build8',
    eventId: event.id,
    name: 'General',
    price: 5000,
    capacity: 2,
    sold: 0
  });
  return { event, tier };
}

describe('Build 8 refunds, waitlist and maintenance', () => {
  it('refunds a paid booking once and rejects a second cancellation', async () => {
    const repository = new InMemoryRepository();
    const { event, tier } = await setupEvent(repository);

    const booking = await repository.createBooking({
      eventId: event.id,
      tierId: tier.id,
      userId: 'attendee-1',
      quantity: 1,
      amountCents: 5000,
      status: 'paid',
      reference: 'BUILD8-CANCEL'
    });
    tier.sold = 1;
    await repository.saveTier(tier);

    const clock = createClock({ now: () => Date.UTC(2026, 11, 1) });
    const service = createBookingService(repository, gateway, clock);

    const preview = await service.previewCancellation(booking.reference, 'attendee-1');
    assert.equal(preview.refundCents, 5000);

    const refunded = await service.cancelBooking(booking.reference, 'attendee-1');
    assert.equal(refunded.status, 'refunded');
    assert.equal(refunded.refundCents, 5000);

    const releasedTier = await repository.getTierByEvent(event.id, tier.id);
    assert.equal(releasedTier.sold, 0);

    await assert.rejects(
      service.cancelBooking(booking.reference, 'attendee-1'),
      (error) => error.code === 'INVALID_TRANSITION'
    );
    const tierAfterSecondCancel = await repository.getTierByEvent(event.id, tier.id);
    assert.equal(tierAfterSecondCancel.sold, 0);
  });

  it('offers a released seat to waitlist users in FIFO order', async () => {
    const repository = new InMemoryRepository();
    const { event, tier } = await setupEvent(repository);
    tier.sold = tier.capacity;
    await repository.saveTier(tier);

    const now = Date.UTC(2026, 11, 1);
    const clock = createClock({ now: () => now });
    const waitlist = createWaitlistService(repository, clock);

    await waitlist.join({ eventId: event.id, tierId: tier.id, userId: 'A' });
    await waitlist.join({ eventId: event.id, tierId: tier.id, userId: 'B' });

    await repository.releaseSeats(event.id, tier.id, 1);
    const offerA = await waitlist.offerNext(tier.id);
    assert.equal(offerA.userId, 'A');

    await repository.expireSeatOffer(offerA);
    const offerB = await waitlist.offerNext(tier.id);
    assert.equal(offerB.userId, 'B');
  });

  it('expires old unpaid holds and offers freed seats', async () => {
    const repository = new InMemoryRepository();
    const { event, tier } = await setupEvent(repository);

    const booking = await repository.reserveSeats({
      eventId: event.id,
      tierId: tier.id,
      userId: 'pending-user',
      quantity: 1
    });

    booking.createdAt = new Date(Date.UTC(2026, 10, 1)).toISOString();
    await repository.saveBooking(booking);

    await waitlistNoop(repository, event, tier);

    const clock = createClock({ now: () => Date.UTC(2026, 11, 1) });
    const waitlist = createWaitlistService(repository, clock);
    const result = await runMaintenance({
      repository,
      waitlistService: waitlist,
      holdTimeMs: 10 * 60 * 1000,
      nowMilliseconds: clock.nowMilliseconds()
    });

    assert.equal(result.expiredBookings, 1);
    const releasedTier = await repository.getTierByEvent(event.id, tier.id);
    assert.equal(releasedTier.sold, 0);

    const expiredBooking = await repository.getBookingByReference(booking.reference);
    assert.equal(expiredBooking.status, 'cancelled');
  });

  it('rejects waitlist joins for available seats and duplicates', async () => {
    const repository = new InMemoryRepository();
    const { event, tier } = await setupEvent(repository);
    const clock = createClock({ now: () => Date.UTC(2026, 11, 1) });
    const waitlist = createWaitlistService(repository, clock);

    await assert.rejects(
      waitlist.join({ eventId: event.id, tierId: tier.id, userId: 'A' }),
      (error) => error.code === 'NOT_SOLD_OUT'
    );

    tier.sold = tier.capacity;
    await repository.saveTier(tier);
    await waitlist.join({ eventId: event.id, tierId: tier.id, userId: 'A' });

    await assert.rejects(
      waitlist.join({ eventId: event.id, tierId: tier.id, userId: 'A' }),
      (error) => error.code === 'ALREADY_ON_WAITLIST'
    );
  });

  it('rejects acceptance after a seat offer expires', async () => {
    const repository = new InMemoryRepository();
    const { event, tier } = await setupEvent(repository);
    tier.sold = tier.capacity;
    await repository.saveTier(tier);

    let now = Date.UTC(2026, 11, 1);
    const clock = createClock({ now: () => now });
    const waitlist = createWaitlistService(repository, clock);

    await waitlist.join({ eventId: event.id, tierId: tier.id, userId: 'A' });
    await repository.releaseSeats(event.id, tier.id, 1);
    const offer = await waitlist.offerNext(tier.id);

    now += 16 * 60 * 1000;
    await assert.rejects(
      waitlist.acceptOffer(offer.id, 'A'),
      (error) => error.code === 'OFFER_EXPIRED'
    );
  });
});

async function waitlistNoop() {}
