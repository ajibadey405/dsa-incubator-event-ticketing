import { newId, newReference } from '../domain/ids.js';
import { DomainError } from '../domain/errors.js';

export class InMemoryRepository {
  constructor() {
    this.events = new Map();
    this.tiers = new Map();
    this.bookings = new Map();
    this.bookingsByReference = new Map();
    this.users = new Map();
  }

  async createEvent(event) {
    const record = { ...event, id: event.id ?? newId(), status: event.status ?? 'draft', organizerId: event.organizerId ?? null };
    this.events.set(record.id, record);
    return record;
  }

  async addTier(tier) {
    const record = { ...tier, id: tier.id ?? newId() };
    this.tiers.set(record.id, record);
    return record;
  }

  async getEvent(eventId) {
    const event = this.events.get(eventId);
    if (!event) throw new DomainError('NOT_FOUND', 'Event not found.');
    return event;
  }

  async listEvents({ publishedOnly = true } = {}) {
    return [...this.events.values()].filter((event) => !publishedOnly || event.status === 'published');
  }

  async listTiersForEvent(eventId) {
    return [...this.tiers.values()].filter((tier) => tier.eventId === eventId);
  }

  async saveEvent(event) {
    this.events.set(event.id, { ...event, organizerId: event.organizerId ?? null });
    return this.events.get(event.id);
  }

  async saveTier(tier) {
    this.tiers.set(tier.id, { ...tier });
    return this.tiers.get(tier.id);
  }

  async getTierByEvent(eventId, tierId) {
    const event = await this.getEvent(eventId);
    const tier = this.tiers.get(tierId);
    if (!tier || tier.eventId !== eventId) {
      throw new DomainError('NOT_FOUND', 'Ticket tier not found.');
    }
    return tier;
  }

  async reserveSeats({ eventId, tierId, userId, quantity }) {
    const tier = await this.getTierByEvent(eventId, tierId);
    if (tier.sold + quantity > tier.capacity) {
      throw new DomainError('SOLD_OUT', 'Not enough seats remaining.');
    }

    tier.sold += quantity;
    await this.saveTier(tier);

    const booking = {
      id: `${eventId}-${tierId}-${userId}-${Date.now()}`,
      eventId,
      tierId,
      userId,
      quantity,
      amountCents: tier.price * quantity,
      status: 'pending',
      reference: newReference(),
    };

    this.bookings.set(booking.id, booking);
    this.bookingsByReference.set(booking.reference, booking);
    return booking;
  }

  async createBooking(booking) {
    const record = {
      ...booking,
      id: booking.id ?? newId(),
      reference: booking.reference ?? newReference(),
      status: booking.status ?? 'pending',
    };
    this.bookings.set(record.id, record);
    this.bookingsByReference.set(record.reference, record);
    return record;
  }

  async getBookingByReference(reference) {
    const booking = this.bookingsByReference.get(reference);
    if (!booking) throw new DomainError('NOT_FOUND', 'Booking not found.');
    return booking;
  }

  async saveBooking(booking) {
    this.bookings.set(booking.id, { ...booking });
    this.bookingsByReference.set(booking.reference, { ...booking });
    return this.bookings.get(booking.id);
  }

  async createUser(user) {
    const record = {
      ...user,
      id: user.id ?? newId(),
      role: user.role ?? 'attendee',
      name: user.name ?? user.email?.split('@')[0] ?? 'User',
    };
    this.users.set(record.id, record);
    this.usersByEmail = this.usersByEmail || new Map();
    this.usersByEmail.set(record.email, record);
    return record;
  }

  async getUserByEmail(email) {
    if (!this.usersByEmail) {
      this.usersByEmail = new Map();
      for (const user of this.users.values()) {
        this.usersByEmail.set(user.email, user);
      }
    }
    return this.usersByEmail.get(email) || null;
  }

  async getUserById(id) {
    return this.users.get(id) || null;
  }

  async listBookingsForUser(userId) {
    return [...this.bookings.values()].filter((booking) => booking.userId === userId);
  }

  async releaseSeats(eventId, tierId, quantity) {
    const tier = await this.getTierByEvent(eventId, tierId);
    tier.sold = Math.max(0, tier.sold - quantity);
    return this.saveTier(tier);
  }
}
