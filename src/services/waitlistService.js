import { DomainError } from '../domain/errors.js';

const DEFAULT_OFFER_MS = 15 * 60 * 1000;

export function createWaitlistService(repository, clock) {
  const offerTimeMs = DEFAULT_OFFER_MS;

  return {
    async join({ tierId, eventId, userId }) {
      if (!tierId || !userId) throw new DomainError('VALIDATION', 'tierId and userId are required.');

      const tier = await repository.getTierByEvent(eventId, tierId);
      if (tier.capacity - tier.sold > 0) {
        throw Object.assign(new Error('Tier still has seats.'), { code: 'NOT_SOLD_OUT', statusCode: 409 });
      }

      if (typeof repository.waitlistEntryExists === 'function' && await repository.waitlistEntryExists(tierId, userId)) {
        throw Object.assign(new Error('Already on waitlist.'), { code: 'ALREADY_ON_WAITLIST', statusCode: 409 });
      }

      const position = typeof repository.nextWaitlistPosition === 'function'
        ? await repository.nextWaitlistPosition(tierId)
        : 1;

      return repository.addWaitlistEntry({ tierId, userId, position, status: 'waiting' });
    },

    async offerNext(tierId) {
      if (typeof repository.getWaitingWaitlistEntry !== 'function') return null;

      const entry = await repository.getWaitingWaitlistEntry(tierId);
      if (!entry) return null;

      const tier = await repository.getTierById(tierId);
      if (tier.capacity - tier.sold <= 0) return null;

      const activeOffer = await repository.getActiveSeatOffer(tierId);
      if (activeOffer) return activeOffer;

      const released = await repository.holdSeatForOffer(tierId, 1);
      if (!released) return null;

      const expiresAt = new Date(clock.nowMilliseconds() + offerTimeMs).toISOString();
      return repository.createSeatOffer({
        waitlistEntryId: entry.id,
        tierId,
        userId: entry.userId,
        quantity: 1,
        status: 'active',
        expiresAt
      });
    },

    async expireOffers() {
      if (typeof repository.listExpiredSeatOffers !== 'function') return [];
      const expired = await repository.listExpiredSeatOffers(clock.nowMilliseconds());

      for (const offer of expired) {
        await repository.expireSeatOffer(offer);
      }
      return expired;
    },

    async acceptOffer(offerId, userId) {
      const offer = typeof repository.getSeatOffer === 'function'
        ? await repository.getSeatOffer(offerId)
        : null;

      if (!offer) throw new DomainError('NOT_FOUND', 'Seat offer not found.');
      if (offer.userId !== userId) throw new DomainError('NOT_FOUND', 'Seat offer not found.');
      if (offer.status !== 'active') throw new DomainError('OFFER_EXPIRED', 'This seat offer is no longer active.');
      if (new Date(offer.expiresAt).getTime() <= clock.nowMilliseconds()) {
        await repository.expireSeatOffer(offer);
        throw new DomainError('OFFER_EXPIRED', 'This seat offer has expired.');
      }

      return repository.acceptSeatOffer(offer);
    },

    async addToWaitlist(eventId, userId, tierId) {
      return this.join({ eventId, tierId, userId });
    },

    async removeFromWaitlist(eventId, userId) {
      if (typeof repository.removeWaitlistEntry === 'function') {
        return repository.removeWaitlistEntry(eventId, userId);
      }
      return null;
    },
  };
}
