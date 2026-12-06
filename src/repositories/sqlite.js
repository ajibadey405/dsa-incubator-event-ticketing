import { newId, newReference } from '../domain/ids.js';
import { DomainError } from '../domain/errors.js';
import { getDatabase } from '../db/connection.js';

export class SQLiteRepository {
  constructor(db = getDatabase()) {
    this.db = db;
  }

  async createEvent(event) {
    const record = { ...event, id: event.id ?? newId(), status: event.status ?? 'draft', organizerId: event.organizerId ?? null };
    this.db.prepare(
      'INSERT INTO events (id, title, city, venue, starts_at, organizer_id, status) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run(record.id, record.title, record.city, record.venue || '', record.startsAt || event.date, record.organizerId ?? null, record.status);
    return record;
  }

  async addTier(tier) {
    const record = { ...tier, id: tier.id ?? newId() };
    this.db.prepare(
      'INSERT INTO ticket_tiers (id, event_id, name, price, capacity, sold) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(record.id, record.eventId, record.name, record.price, record.capacity, record.sold ?? 0);
    return record;
  }

  async getEvent(eventId) {
    const row = this.db.prepare('SELECT * FROM events WHERE id = ?').get(eventId);
    if (!row) throw new DomainError('NOT_FOUND', 'Event not found.');
    return {
      id: row.id,
      title: row.title,
      city: row.city,
      venue: row.venue,
      startsAt: row.starts_at,
      organizerId: row.organizer_id,
      status: row.status,
    };
  }

  async listEvents({ publishedOnly = true } = {}) {
    const rows = publishedOnly
      ? this.db.prepare('SELECT * FROM events WHERE status = ? ORDER BY starts_at ASC').all('published')
      : this.db.prepare('SELECT * FROM events ORDER BY starts_at ASC').all();

    return rows.map((row) => ({
      id: row.id,
      title: row.title,
      city: row.city,
      venue: row.venue,
      startsAt: row.starts_at,
      organizerId: row.organizer_id,
      status: row.status,
    }));
  }

  async listTiersForEvent(eventId) {
    const rows = this.db.prepare('SELECT * FROM ticket_tiers WHERE event_id = ? ORDER BY name ASC').all(eventId);
    return rows.map((row) => ({
      id: row.id,
      eventId: row.event_id,
      name: row.name,
      price: row.price,
      capacity: row.capacity,
      sold: row.sold,
    }));
  }

  async saveEvent(event) {
    this.db.prepare(
      'UPDATE events SET title = ?, city = ?, venue = ?, starts_at = ?, organizer_id = ?, status = ? WHERE id = ?'
    ).run(event.title, event.city, event.venue, event.startsAt, event.organizerId ?? null, event.status, event.id);
    return this.getEvent(event.id);
  }

  async saveTier(tier) {
    this.db.prepare(
      'UPDATE ticket_tiers SET event_id = ?, name = ?, price = ?, capacity = ?, sold = ? WHERE id = ?'
    ).run(tier.eventId, tier.name, tier.price, tier.capacity, tier.sold, tier.id);
    return this.getTierByEvent(tier.eventId, tier.id);
  }

  async getTierByEvent(eventId, tierId) {
    const row = this.db.prepare('SELECT * FROM ticket_tiers WHERE id = ? AND event_id = ?').get(tierId, eventId);
    if (!row) throw new DomainError('NOT_FOUND', 'Ticket tier not found.');
    return {
      id: row.id,
      eventId: row.event_id,
      name: row.name,
      price: row.price,
      capacity: row.capacity,
      sold: row.sold,
    };
  }

  async createBooking(booking) {
    const record = {
      ...booking,
      id: booking.id ?? newId(),
      reference: booking.reference ?? newReference(),
      status: booking.status ?? 'pending',
    };

    this.db.prepare(
      'INSERT INTO bookings (id, event_id, tier_id, user_id, quantity, amount_cents, status, reference) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(
      record.id,
      record.eventId,
      record.tierId,
      record.userId,
      record.quantity,
      record.amountCents,
      record.status,
      record.reference,
    );

    return record;
  }

  async getBookingByReference(reference) {
    const row = this.db.prepare('SELECT * FROM bookings WHERE reference = ?').get(reference);
    if (!row) throw new DomainError('NOT_FOUND', 'Booking not found.');
    return {
      id: row.id,
      eventId: row.event_id,
      tierId: row.tier_id,
      userId: row.user_id,
      quantity: row.quantity,
      amountCents: row.amount_cents,
      status: row.status,
      reference: row.reference,
      cancellationReason: row.cancellation_reason ?? null,
    };
  }

  async saveBooking(booking) {
    this.db.prepare(
      'UPDATE bookings SET event_id = ?, tier_id = ?, user_id = ?, quantity = ?, amount_cents = ?, status = ?, reference = ?, cancellation_reason = ? WHERE id = ?'
    ).run(
      booking.eventId,
      booking.tierId,
      booking.userId,
      booking.quantity,
      booking.amountCents,
      booking.status,
      booking.reference,
      booking.cancellationReason ?? null,
      booking.id,
    );

    return this.getBookingByReference(booking.reference);
  }

  async reserveSeats({ eventId, tierId, userId, quantity }) {
    const tier = await this.getTierByEvent(eventId, tierId);

    const booking = {
      id: `${eventId}-${tierId}-${userId}-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
      eventId,
      tierId,
      userId,
      quantity,
      amountCents: tier.price * quantity,
      status: 'pending',
      reference: newReference(),
    };

    this.db.exec('BEGIN IMMEDIATE');

    try {
      const result = this.db.prepare(
        'UPDATE ticket_tiers SET sold = sold + ? WHERE id = ? AND sold + ? <= capacity'
      ).run(quantity, tierId, quantity);

      if (result.changes !== 1) {
        throw new DomainError('SOLD_OUT', 'Not enough seats remaining.');
      }

      this.db.prepare(
        'INSERT INTO bookings (id, event_id, tier_id, user_id, quantity, amount_cents, status, reference) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
      ).run(
        booking.id,
        booking.eventId,
        booking.tierId,
        booking.userId,
        booking.quantity,
        booking.amountCents,
        booking.status,
        booking.reference,
      );

      this.db.exec('COMMIT');
      return booking;
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  async createUser(user) {
    const record = {
      ...user,
      id: user.id ?? newId(),
      role: user.role ?? 'attendee',
      name: user.name ?? user.email?.split('@')[0] ?? 'User',
    };

    this.db.prepare(
      'INSERT INTO users (id, name, email, password_hash, role) VALUES (?, ?, ?, ?, ?)'
    ).run(record.id, record.name, record.email, record.passwordHash, record.role);

    return record;
  }

  async getUserByEmail(email) {
    const row = this.db.prepare('SELECT * FROM users WHERE email = ?').get(email);
    if (!row) return null;
    return {
      id: row.id,
      name: row.name,
      email: row.email,
      passwordHash: row.password_hash,
      role: row.role,
    };
  }

  async getUserById(id) {
    const row = this.db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    if (!row) return null;
    return {
      id: row.id,
      name: row.name,
      email: row.email,
      passwordHash: row.password_hash,
      role: row.role,
    };
  }

  async listBookingsForUser(userId) {
    const rows = this.db.prepare('SELECT * FROM bookings WHERE user_id = ? ORDER BY created_at DESC').all(userId);
    return rows.map((row) => ({
      id: row.id,
      eventId: row.event_id,
      tierId: row.tier_id,
      userId: row.user_id,
      quantity: row.quantity,
      amountCents: row.amount_cents,
      status: row.status,
      reference: row.reference,
    }));
  }

  async listOwnedEventsForOrganizer(organizerId) {
    const rows = this.db.prepare('SELECT * FROM events WHERE organizer_id = ? ORDER BY starts_at ASC').all(organizerId);
    return rows.map((row) => ({
      id: row.id,
      title: row.title,
      city: row.city,
      venue: row.venue,
      startsAt: row.starts_at,
      status: row.status,
      organizerId: row.organizer_id,
    }));
  }

  async listAttendeeRegistrationsForOrganizer(organizerId) {
    const rows = this.db.prepare(`
      SELECT b.id, b.reference, b.event_id, b.tier_id, b.quantity,
             b.amount_cents, b.status, b.created_at,
             e.title AS event_title, e.starts_at,
             t.name AS tier_name,
             u.id AS attendee_id, u.name AS attendee_name, u.email AS attendee_email
      FROM bookings b
      JOIN events e ON e.id = b.event_id
      JOIN ticket_tiers t ON t.id = b.tier_id
      JOIN users u ON u.id = b.user_id
      WHERE e.organizer_id = ?
      ORDER BY b.created_at DESC, b.rowid DESC
    `).all(organizerId);

    return rows.map((row) => ({
      bookingId: row.id,
      reference: row.reference,
      eventId: row.event_id,
      eventTitle: row.event_title,
      startsAt: row.starts_at,
      tierId: row.tier_id,
      tierName: row.tier_name,
      quantity: row.quantity,
      amountCents: row.amount_cents,
      status: row.status,
      registeredAt: row.created_at,
      attendee: {
        id: row.attendee_id,
        name: row.attendee_name,
        email: row.attendee_email,
      },
    }));
  }

  async releaseSeats(eventId, tierId, quantity) {
    const result = this.db.prepare(
      'UPDATE ticket_tiers SET sold = MAX(sold - ?, 0) WHERE id = ? AND event_id = ?'
    ).run(quantity, tierId, eventId);

    if (result.changes !== 1) {
      throw new DomainError('NOT_FOUND', 'Ticket tier not found.');
    }

    return this.getTierByEvent(eventId, tierId);
  }

  async compareAndSetBookingStatus(reference, fromStatus, toStatus, cancellationReason = null, checkedAt = null) {
    const result = this.db.prepare(
      'UPDATE bookings SET status = ?, cancellation_reason = COALESCE(?, cancellation_reason), checked_in_at = CASE WHEN ? = ? THEN COALESCE(checked_in_at, ?) ELSE checked_in_at END WHERE reference = ? AND status = ?'
    ).run(toStatus, cancellationReason, toStatus, 'checked_in', checkedAt, reference, fromStatus);

    if (result.changes !== 1) return null;
    return this.getBookingByReference(reference);
  }

  async waitlistEntryExists(tierId, userId) {
    return Boolean(this.db.prepare('SELECT 1 FROM waitlist_entries WHERE tier_id = ? AND user_id = ?').get(tierId, userId));
  }

  async nextWaitlistPosition(tierId) {
    const row = this.db.prepare('SELECT COALESCE(MAX(position), 0) + 1 AS position FROM waitlist_entries WHERE tier_id = ?').get(tierId);
    return row.position;
  }

  async addWaitlistEntry({ tierId, userId, position, status = 'waiting' }) {
    const id = `${tierId}-${userId}-${Date.now()}`;
    this.db.prepare(
      'INSERT INTO waitlist_entries (id, tier_id, user_id, position, status) VALUES (?, ?, ?, ?, ?)'
    ).run(id, tierId, userId, position, status);
    return this.db.prepare('SELECT * FROM waitlist_entries WHERE id = ?').get(id);
  }

  async getTierById(tierId) {
    const row = this.db.prepare('SELECT * FROM ticket_tiers WHERE id = ?').get(tierId);
    if (!row) throw new DomainError('NOT_FOUND', 'Ticket tier not found.');
    return { id: row.id, eventId: row.event_id, name: row.name, price: row.price, capacity: row.capacity, sold: row.sold };
  }

  async getWaitingWaitlistEntry(tierId) {
    const row = this.db.prepare(
      'SELECT * FROM waitlist_entries WHERE tier_id = ? AND status = ? ORDER BY position ASC LIMIT 1'
    ).get(tierId, 'waiting');
    if (!row) return null;
    return { id: row.id, tierId: row.tier_id, userId: row.user_id, position: row.position, status: row.status };
  }

  async getActiveSeatOffer(tierId) {
    const row = this.db.prepare(
      'SELECT * FROM seat_offers WHERE tier_id = ? AND status = ? ORDER BY created_at ASC LIMIT 1'
    ).get(tierId, 'active');
    if (!row) return null;
    return { id: row.id, waitlistEntryId: row.waitlist_entry_id, tierId: row.tier_id, userId: row.user_id, quantity: row.quantity, status: row.status, expiresAt: row.expires_at };
  }

  async holdSeatForOffer(tierId, quantity) {
    const result = this.db.prepare(
      'UPDATE ticket_tiers SET sold = sold + ? WHERE id = ? AND sold + ? <= capacity'
    ).run(quantity, tierId, quantity);
    return result.changes === 1;
  }

  async createSeatOffer({ waitlistEntryId, tierId, userId, quantity, status, expiresAt }) {
    const id = `offer-${tierId}-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
    this.db.exec('BEGIN IMMEDIATE');
    try {
      this.db.prepare(
        'UPDATE waitlist_entries SET status = ? WHERE id = ? AND status = ?'
      ).run('offered', waitlistEntryId, 'waiting');
      this.db.prepare(
        'INSERT INTO seat_offers (id, waitlist_entry_id, tier_id, user_id, quantity, status, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
      ).run(id, waitlistEntryId, tierId, userId, quantity, status, expiresAt);
      this.db.exec('COMMIT');
      return this.getSeatOffer(id);
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  async getSeatOffer(id) {
    const row = this.db.prepare('SELECT * FROM seat_offers WHERE id = ?').get(id);
    if (!row) return null;
    return { id: row.id, waitlistEntryId: row.waitlist_entry_id, tierId: row.tier_id, userId: row.user_id, quantity: row.quantity, status: row.status, expiresAt: row.expires_at };
  }

  async listExpiredSeatOffers(nowMilliseconds) {
    const rows = this.db.prepare(
      'SELECT * FROM seat_offers WHERE status = ? AND expires_at <= ?'
    ).all('active', new Date(nowMilliseconds).toISOString());
    return rows.map((row) => ({ id: row.id, waitlistEntryId: row.waitlist_entry_id, tierId: row.tier_id, userId: row.user_id, quantity: row.quantity, status: row.status, expiresAt: row.expires_at }));
  }

  async expireSeatOffer(offer) {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const active = this.db.prepare('UPDATE seat_offers SET status = ? WHERE id = ? AND status = ?').run('expired', offer.id, 'active');
      if (active.changes !== 1) {
        this.db.exec('COMMIT');
        return null;
      }
      this.db.prepare('UPDATE waitlist_entries SET status = ? WHERE id = ?').run('expired', offer.waitlistEntryId);
      this.db.prepare('UPDATE ticket_tiers SET sold = MAX(sold - ?, 0) WHERE id = ?').run(offer.quantity, offer.tierId);
      this.db.exec('COMMIT');
      return this.getSeatOffer(offer.id);
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  async acceptSeatOffer(offer) {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const accepted = this.db.prepare('UPDATE seat_offers SET status = ? WHERE id = ? AND status = ?').run('accepted', offer.id, 'active');
      if (accepted.changes !== 1) throw new DomainError('OFFER_EXPIRED', 'This seat offer is no longer active.');

      this.db.prepare('UPDATE waitlist_entries SET status = ? WHERE id = ?').run('accepted', offer.waitlistEntryId);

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
      this.db.prepare(
        'INSERT INTO bookings (id, event_id, tier_id, user_id, quantity, amount_cents, status, reference) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
      ).run(booking.id, booking.eventId, booking.tierId, booking.userId, booking.quantity, booking.amountCents, booking.status, booking.reference);

      this.db.exec('COMMIT');
      return { offer: await this.getSeatOffer(offer.id), booking };
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  async listExpiredPendingBookings(cutoffIso) {
    const rows = this.db.prepare(
      'SELECT * FROM bookings WHERE status = ? AND datetime(created_at) <= datetime(?)'
    ).all('pending', cutoffIso);
    return rows.map((row) => ({
      id: row.id,
      eventId: row.event_id,
      tierId: row.tier_id,
      userId: row.user_id,
      quantity: row.quantity,
      amountCents: row.amount_cents,
      status: row.status,
      reference: row.reference,
      createdAt: row.created_at
    }));
  }

  async listSeatOffersForUser(userId) {
    const rows = this.db.prepare(
      'SELECT * FROM seat_offers WHERE user_id = ? AND status = ? ORDER BY expires_at ASC'
    ).all(userId, 'active');
    return rows.map((row) => ({
      id: row.id,
      waitlistEntryId: row.waitlist_entry_id,
      tierId: row.tier_id,
      userId: row.user_id,
      quantity: row.quantity,
      status: row.status,
      expiresAt: row.expires_at
    }));
  }

  async checkInUser(bookingId, checkedInAt) {
    const result = this.db.prepare(
      'UPDATE bookings SET checked_in_at = ?, status = "checked_in" WHERE id = ?'
    ).run(checkedInAt, bookingId);

    if (result.changes !== 1) {
      throw new DomainError('NOT_FOUND', 'Booking not found or already checked in.');
    }

    return this.getBookingByReference(bookingId);
  }

  async getCheckInStatus(bookingId) {
    const row = this.db.prepare('SELECT checked_in_at FROM bookings WHERE id = ?').get(bookingId);
    if (!row) throw new DomainError('NOT_FOUND', 'Booking not found.');
    return { checkedInAt: row.checked_in_at ?? null };
  }

  async recordCheckin(reference, staffUserId, checkedAt) {
    const result = this.db.prepare(
      'UPDATE bookings SET checked_in_at = COALESCE(checked_in_at, ?) WHERE reference = ? AND status = ?'
    ).run(checkedAt, reference, 'checked_in');
    return result.changes === 1;
  }
}
