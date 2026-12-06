import { DomainError } from '../domain/errors.js';
import { filterEvents, sortEvents } from '../domain/eventSearch.js';

export function createEventService(repository) {
  return {
    async createEvent(input, user) {
      if (!user || user.role !== 'organizer') {
        throw new DomainError('FORBIDDEN', 'Only organizers can create events.');
      }

      const startsAt = input.startsAt || input.date;
      if (!input || !input.title || !input.city || !startsAt) {
        throw new DomainError('VALIDATION', 'title, city and date are required.');
      }

      const event = {
        id: input.id,
        title: input.title,
        city: input.city,
        venue: input.venue || '',
        startsAt,
        status: 'draft',
        organizerId: user.id,
      };

      return repository.createEvent(event);
    },

    async addTier(eventId, tierInput, user) {
      const event = await repository.getEvent(eventId);
      if (user && event.organizerId && event.organizerId !== user.id) {
        throw new DomainError('FORBIDDEN', 'You can only change your own events.');
      }

      const priceCents = tierInput.priceCents ?? tierInput.price;
      if (!tierInput || !tierInput.name || !Number.isInteger(priceCents) || priceCents < 0 || !Number.isInteger(tierInput.capacity) || tierInput.capacity < 1) {
        throw new DomainError('VALIDATION', 'Tier name, integer price and capacity are required.');
      }

      const tier = {
        id: tierInput.id,
        eventId,
        name: tierInput.name,
        price: priceCents,
        capacity: tierInput.capacity,
        sold: 0,
      };

      return repository.addTier(tier);
    },

    async publishEvent(eventId, user) {
      const event = await repository.getEvent(eventId);
      if (user && event.organizerId && event.organizerId !== user.id) {
        throw new DomainError('FORBIDDEN', 'You can only change your own events.');
      }

      const tiers = await repository.listTiersForEvent(eventId);
      if (tiers.length === 0) {
        throw new DomainError('INVALID_STATE', 'An event must have at least one tier before publishing.');
      }
      const published = { ...event, status: 'published' };
      return repository.saveEvent(published);
    },

    async unpublishEvent(eventId, user) {
      const event = await repository.getEvent(eventId);
      if (user && event.organizerId && event.organizerId !== user.id) {
        throw new DomainError('FORBIDDEN', 'You can only change your own events.');
      }
      return repository.saveEvent({ ...event, status: 'draft' });
    },

    async listEvents(criteria = {}, sortBy = 'date') {
      const events = await repository.listEvents({ publishedOnly: true });
      const summaries = await Promise.all(
        events.map(async (event) => {
          const tiers = await repository.listTiersForEvent(event.id);
          return {
            id: event.id,
            title: event.title,
            city: event.city,
            venue: event.venue,
            startsAt: event.startsAt,
            status: event.status,
            tierCount: tiers.length,
            minPriceCents: tiers.length ? Math.min(...tiers.map((tier) => tier.price)) : null,
            seatsLeft: tiers.reduce((total, tier) => total + (tier.capacity - tier.sold), 0),
          };
        })
      );

      const filtered = filterEvents(summaries, criteria);
      return sortEvents(filtered, sortBy);
    },

    async getEventDetail(eventId) {
      const event = await repository.getEvent(eventId);
      const tiers = await repository.listTiersForEvent(eventId);
      return {
        ...event,
        tiers: tiers.map((tier) => ({
          id: tier.id,
          eventId: tier.eventId,
          name: tier.name,
          price: tier.price,
          priceCents: tier.price,
          capacity: tier.capacity,
          sold: tier.sold,
        })),
      };
    },

    async updateEvent(eventId, input, user) {
      if (!user || user.role !== 'organizer') {
        throw new DomainError('FORBIDDEN', 'Only organizers can edit events.', 403);
      }

      const event = await repository.getEvent(eventId);
      if (!event.organizerId || event.organizerId !== user.id) {
        throw new DomainError('FORBIDDEN', 'You can only edit your own events.', 403);
      }

      const startsAt = input.startsAt || input.date;
      if (!input.title || !input.city || !startsAt) {
        throw new DomainError('VALIDATION', 'title, city and date are required.', 400);
      }

      return repository.saveEvent({
        ...event,
        title: input.title.trim(),
        city: input.city.trim(),
        venue: (input.venue || '').trim(),
        startsAt,
      });
    },

    async updateTier(eventId, tierId, input, user) {
      if (!user || user.role !== 'organizer') {
        throw new DomainError('FORBIDDEN', 'Only organizers can edit ticket tiers.', 403);
      }

      const event = await repository.getEvent(eventId);
      if (!event.organizerId || event.organizerId !== user.id) {
        throw new DomainError('FORBIDDEN', 'You can only edit tiers for your own events.', 403);
      }

      const tier = await repository.getTierByEvent(eventId, tierId);
      const priceCents = input.priceCents ?? input.price;
      const name = typeof input.name === 'string' ? input.name.trim() : '';
      const capacity = Number(input.capacity);

      if (!name || !Number.isInteger(priceCents) || priceCents < 0) {
        throw new DomainError('VALIDATION', 'Tier name and a non-negative whole-cents price are required.', 400);
      }
      if (!Number.isInteger(capacity) || capacity < tier.sold) {
        throw new DomainError('VALIDATION', 'Capacity cannot be less than tickets already sold.', 400);
      }

      return repository.saveTier({
        ...tier,
        name,
        price: priceCents,
        capacity,
      });
    },
  };
}
