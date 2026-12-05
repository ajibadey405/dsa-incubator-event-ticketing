import { DomainError } from '../domain/errors.js';
import { assertTransition } from '../domain/bookingStateMachine.js';
import { chargeCard } from '../lib/mockPaymentGateway.js';

export function createBookingService(repository, paymentGateway = { charge: chargeCard }) {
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
        const result = await paymentGateway.charge({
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

      if (booking.status !== 'paid') {
        throw Object.assign(new Error('This booking cannot be paid in its current state.'), { code: 'INVALID_TRANSITION', statusCode: 400 });
      }

      throw Object.assign(new Error('Booking is already paid.'), { code: 'INVALID_TRANSITION', statusCode: 400 });
    },

    async cancelBooking(reference, userId) {
      const booking = await repository.getBookingByReference(reference);
      if (!userId) {
        throw new DomainError('VALIDATION', 'An authenticated user is required.');
      }
      if (booking.userId !== userId) {
        throw Object.assign(new Error('Booking not found.'), { code: 'NOT_FOUND', statusCode: 404 });
      }
      if (booking.status !== 'pending') {
        throw Object.assign(new Error('Only unpaid bookings can be cancelled.'), { code: 'INVALID_TRANSITION', statusCode: 400 });
      }

      const updated = { ...booking, status: 'cancelled' };
      assertTransition('pending', 'cancelled');

      if (typeof repository.releaseSeats === 'function') {
        await repository.releaseSeats(booking.eventId, booking.tierId, booking.quantity);
      } else {
        const tier = await repository.getTierByEvent(booking.eventId, booking.tierId);
        tier.sold = Math.max(0, tier.sold - booking.quantity);
        await repository.saveTier(tier);
      }

      return repository.saveBooking(updated);
    },
  };
}
