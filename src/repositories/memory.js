import { newId, newReference } from '../domain/ids.js';
import { DomainError } from '../domain/errors.js';

export class InMemoryRepository {
  constructor() {
    this.events = new Map();
    this.tiers = new Map();
    this.bookings = new Map();
    this.bookingsByReference = new Map();
    this.users = new Map();
    this.waitlistEntries = [];
    this.seatOffers = [];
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
      createdAt: new Date().toISOString(),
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
      createdAt: booking.createdAt ?? new Date().toISOString(),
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

  async compareAndSetBookingStatus(reference, fromStatus, toStatus, cancellationReason = null, checkedAt = null) {
    const booking = this.bookingsByReference.get(reference);
    if (!booking || booking.status !== fromStatus) return null;
    const updated = {
      ...booking,
      status: toStatus,
      cancellationReason: cancellationReason ?? booking.cancellationReason ?? null,
      checkedInAt: toStatus === 'checked_in' ? (booking.checkedInAt || checkedAt || new Date().toISOString()) : booking.checkedInAt ?? null
    };
    this.bookings.set(booking.id, updated);
    this.bookingsByReference.set(reference, updated);
    return updated;
  }

  async waitlistEntryExists(tierId, userId) {
    return this.waitlistEntries.some((entry) => entry.tierId === tierId && entry.userId === userId);
  }

  async nextWaitlistPosition(tierId) {
    const positions = this.waitlistEntries.filter((entry) => entry.tierId === tierId).map((entry) => entry.position);
    return positions.length ? Math.max(...positions) + 1 : 1;
  }

  async addWaitlistEntry(entry) {
    const record = { id: `wait-${Date.now()}-${Math.random()}`, ...entry };
    this.waitlistEntries.push(record);
    return record;
  }

  async removeWaitlistEntry(eventId, userId) {
    this.waitlistEntries = this.waitlistEntries.filter((entry) => !(entry.eventId === eventId && entry.userId === userId));
  }

  async getWaitingWaitlistEntry(tierId) {
    return this.waitlistEntries.find((entry) => entry.tierId === tierId && entry.status === 'waiting') || null;
  }

  async getActiveSeatOffer(tierId) {
    return this.seatOffers.find((offer) => offer.tierId === tierId && offer.status === 'active') || null;
  }

  async holdSeatForOffer(tierId, quantity) {
    const tier = await this.getTierById(tierId);
    if (tier.sold + quantity > tier.capacity) return false;
    tier.sold += quantity;
    await this.saveTier(tier);
    return true;
  }

  async getTierById(tierId) {
    for (const tier of this.tiers.values()) {
      if (tier.id === tierId) return tier;
    }
    throw new DomainError('NOT_FOUND', 'Ticket tier not found.');
  }

  async createSeatOffer(offer) {
    const record = { id: `offer-${Date.now()}-${Math.random()}`, ...offer };
    this.seatOffers.push(record);
    const entry = this.waitlistEntries.find((item) => item.id === record.waitlistEntryId);
    if (entry) entry.status = 'offered';
    return record;
  }

  async getSeatOffer(id) {
    return this.seatOffers.find((offer) => offer.id === id) || null;
  }

  async listExpiredSeatOffers(nowMilliseconds) {
    return this.seatOffers.filter((offer) => offer.status === 'active' && new Date(offer.expiresAt).getTime() <= nowMilliseconds);
  }

  async expireSeatOffer(offer) {
    offer.status = 'expired';
    const entry = this.waitlistEntries.find((item) => item.id === offer.waitlistEntryId);
    if (entry) entry.status = 'expired';
    const tier = await this.getTierById(offer.tierId);
    await this.releaseSeats(tier.eventId, offer.tierId, offer.quantity);
  }

  async acceptSeatOffer(offer) {
    offer.status = 'accepted';
    const entry = this.waitlistEntries.find((item) => item.id === offer.waitlistEntryId);
    if (entry) entry.status = 'accepted';
    const tier = await this.getTierById(offer.tierId);
    const booking = {
      id: `waitlist-${offer.id}-${Date.now()}`,
      eventId: tier.eventId,
      tierId: offer.tierId,
      userId: offer.userId,
      quantity: offer.quantity,
      amountCents: tier.price * offer.quantity,
      status: 'pending',
      reference: `WAIT-${Math.random().toString(36).slice(2, 8).toUpperCase()}`
    };
    await this.createBooking(booking);
    return { offer, booking };
  }

  async listExpiredPendingBookings(cutoffIso) {
    return [...this.bookings.values()].filter((booking) => booking.status === 'pending' && booking.createdAt && booking.createdAt <= cutoffIso);
  }

  async listSeatOffersForUser(userId) {
    this.seatOffers ||= [];
    return this.seatOffers.filter((offer) => offer.userId === userId && offer.status === 'active');
  }

  async recordCheckin(reference, staffUserId, checkedAt) {
    const booking = this.bookingsByReference.get(reference);
    if (!booking) return false;
    const updated = { ...booking, checkedInAt: booking.checkedInAt || checkedAt, checkedInBy: booking.checkedInBy || staffUserId };
    this.bookings.set(booking.id, updated);
    this.bookingsByReference.set(reference, updated);
    return true;
  }

  async listOwnedEventsForOrganizer(organizerId) {
    return [...this.events.values()].filter((event) => event.organizerId === organizerId);
  }

  async listAttendeeRegistrationsForOrganizer(organizerId) {
    const ownedEventIds = new Set(
      [...this.events.values()].filter((event) => event.organizerId === organizerId).map((event) => event.id)
    );

    return [...this.bookings.values()].flatMap((booking) => {
      if (!ownedEventIds.has(booking.eventId)) return [];
      const event = this.events.get(booking.eventId);
      const tier = this.tiers.get(booking.tierId);
      const attendee = this.users.get(booking.userId);
      return [{
        bookingId: booking.id,
        reference: booking.reference,
        eventId: booking.eventId,
        eventTitle: event?.title,
        startsAt: event?.startsAt,
        tierId: booking.tierId,
        tierName: tier?.name,
        quantity: booking.quantity,
        amountCents: booking.amountCents,
        status: booking.status,
        registeredAt: booking.createdAt ?? null,
        attendee: attendee ? { id: attendee.id, name: attendee.name, email: attendee.email } : null,
      }];
    });
  }
}
