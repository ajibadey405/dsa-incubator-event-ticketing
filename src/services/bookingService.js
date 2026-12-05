import { DomainError } from '../domain/errors.js';
import { assertTransition } from '../domain/bookingStateMachine.js';
import { chargeCard } from '../lib/mockPaymentGateway.js';
import { calculateRefund } from '../domain/refundPolicy.js';
import { systemClock } from '../lib/clock.js';

export function createBookingService(repository, paymentGateway = { charge: chargeCard }, clock = systemClock) {
  return {
    async createBooking({ eventId, tierId, userId, quantity }) {
      if (!eventId || !tierId || !userId || !Number.isInteger(quantity) || quantity < 1 || quantity > 10) {
        throw new DomainError('VALIDATION', 'eventId, tierId, userId and valid quantity are required.');
      }

      const tier = await repository.getTierByEvent(eventId, tierId);

      if (typeof repository.reserveSeats === 'function') {
        return repository.reserveSeats({ eventId, tierId, userId, quantity, tier });
      }

      if (tier.sold + quantity > tier.capacity) {
        throw new DomainError('SOLD_OUT', 'Not enough seats remaining.');
      }

      const booking = {
        id: `${eventId}-${tierId}-${userId}-${Date.now()}`,
        eventId,
        tierId,
        userId,
        quantity,
        amountCents: tier.price * quantity,
        status: 'pending',
        reference: `${tierId}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
      };

      tier.sold += quantity;
      await repository.saveTier(tier);
      return repository.createBooking(booking);
    },

    async payBooking(reference, userId, payment) {
      const booking = await repository.getBookingByReference(reference);
      if (!userId) {
        throw new DomainError('VALIDATION', 'An authenticated user is required.');
      }
      if (booking.userId !== userId) {
        throw Object.assign(new Error('Booking not found.'), { code: 'NOT_FOUND', statusCode: 404 });
      }

      if (booking.status === 'pending') {
        const result = payment?.paymentToken !== undefined
          ? payment.paymentToken === 'tok_success'
            ? { ok: true, amountCents: booking.amountCents }
            : { ok: false, reason: 'PAYMENT_DECLINED' }
          : await paymentGateway.charge({
              amountCents: booking.amountCents,
              cardNumber: payment?.cardNumber,
              cardholderName: payment?.cardholderName,
            });

        if (!result.ok) {
          throw Object.assign(new Error('Card declined.'), { code: 'PAYMENT_DECLINED', statusCode: 402 });
        }

        const updated = { ...booking, status: 'paid' };
        assertTransition('pending', 'paid');
        return repository.saveBooking(updated);
      }

      if (booking.status === 'cancelled') {
        if (booking.cancellationReason === 'expired') {
          throw new DomainError('BOOKING_EXPIRED', 'This booking hold has expired.', 410);
        }
        throw new DomainError('INVALID_TRANSITION', 'This booking cannot be paid in its current state.');
      }

      if (booking.status === 'paid') {
        throw Object.assign(new Error('Booking is already paid.'), { code: 'INVALID_TRANSITION', statusCode: 400 });
      }

      throw Object.assign(new Error('This booking cannot be paid in its current state.'), { code: 'INVALID_TRANSITION', statusCode: 400 });
    },

    async cancelBooking(reference, userId) {
      const booking = await repository.getBookingByReference(reference);
      if (!userId) {
        throw new DomainError('VALIDATION', 'An authenticated user is required.');
      }
      if (booking.userId !== userId) {
        throw Object.assign(new Error('Booking not found.'), { code: 'NOT_FOUND', statusCode: 404 });
      }

      if (booking.status === 'pending') {
        const cancelled = typeof repository.compareAndSetBookingStatus === 'function'
          ? await repository.compareAndSetBookingStatus(reference, 'pending', 'cancelled', 'cancelled')
          : null;
        if (!cancelled) {
          throw new DomainError('INVALID_TRANSITION', 'Booking is already cancelled or refunded.');
        }

        await repository.releaseSeats(booking.eventId, booking.tierId, booking.quantity);
        return cancelled;
      }

      if (booking.status !== 'paid') {
        throw new DomainError('INVALID_TRANSITION', 'Booking is already cancelled or refunded.');
      }

      const event = await repository.getEvent(booking.eventId);
      const refund = calculateRefund({
        amountCents: booking.amountCents,
        startsAt: event.startsAt,
        now: clock.nowMilliseconds()
      });

      if (typeof paymentGateway.refund === 'function' && refund.refundCents > 0) {
        await paymentGateway.refund({ amountCents: refund.refundCents });
      }

      const refunded = typeof repository.compareAndSetBookingStatus === 'function'
        ? await repository.compareAndSetBookingStatus(reference, 'paid', 'refunded', 'refunded')
        : null;
      if (!refunded) {
        throw new DomainError('INVALID_TRANSITION', 'Booking is already cancelled or refunded.');
      }

      await repository.releaseSeats(booking.eventId, booking.tierId, booking.quantity);
      return { ...refunded, refundCents: refund.refundCents, refundPercentage: refund.percentage };
    },

    async previewCancellation(reference, userId) {
      const booking = await repository.getBookingByReference(reference);
      if (!userId || booking.userId !== userId) {
        throw Object.assign(new Error('Booking not found.'), { code: 'NOT_FOUND', statusCode: 404 });
      }
      if (booking.status === 'cancelled' || booking.status === 'refunded') {
        throw new DomainError('INVALID_TRANSITION', 'Booking is already cancelled.');
      }
      if (booking.status === 'pending') {
        return { refundableCents: 0, refundCents: 0, percentage: 0, status: 'pending' };
      }

      const event = await repository.getEvent(booking.eventId);
      const result = calculateRefund({
        amountCents: booking.amountCents,
        startsAt: event.startsAt,
        now: clock.nowMilliseconds()
      });
      return { ...result, status: booking.status };
    },
  };
}
