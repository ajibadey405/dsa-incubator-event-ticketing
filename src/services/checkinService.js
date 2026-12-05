import { verifyTicketToken } from '../lib/ticketToken.js';
import { DomainError } from '../domain/errors.js';

export function createCheckinService(repository, now = () => new Date()) {
  return {
    async checkIn({ code, staffUserId, eventId }) {
      let payload;
      try {
        payload = verifyTicketToken(code);
      } catch (error) {
        throw Object.assign(new Error('Invalid ticket token.'), {
          code: 'INVALID',
          statusCode: error.statusCode || 400
        });
      }

      if (!staffUserId) {
        throw new DomainError('UNAUTHENTICATED', 'Staff authentication is required.', 401);
      }

      const booking = await repository.getBookingByReference(payload.bookingReference);

      if (booking.status === 'cancelled' || booking.status === 'refunded') {
        throw new DomainError('INVALID_TRANSITION', 'This booking is cancelled or refunded.');
      }

      if (booking.status === 'checked_in') {
        throw Object.assign(new Error('Ticket has already been scanned.'), {
          code: 'DUPLICATE',
          statusCode: 409,
          firstUsedAt: booking.checkedInAt ?? booking.checked_in_at ?? null
        });
      }

      if (booking.status !== 'paid') {
        throw new DomainError('INVALID_TRANSITION', 'Only paid bookings can be checked in.');
      }

      if (eventId && booking.eventId !== eventId) {
        throw new DomainError('FORBIDDEN', 'Ticket belongs to a different event.', 403);
      }

      const checkedAt = now().toISOString();
      const checked = await repository.compareAndSetBookingStatus(
        booking.reference,
        'paid',
        'checked_in',
        'checked-in',
        checkedAt
      );

      if (!checked) {
        const current = await repository.getBookingByReference(booking.reference);
        throw Object.assign(new Error('Ticket has already been scanned.'), {
          code: 'DUPLICATE',
          statusCode: 409,
          firstUsedAt: current.checkedInAt ?? current.checked_in_at ?? null
        });
      }

      await repository.recordCheckin(booking.reference, staffUserId, checkedAt);
      return { booking: await repository.getBookingByReference(booking.reference), admitted: true };
    }
  };
}
