export async function runMaintenance({ repository, waitlistService, holdTimeMs = 10 * 60 * 1000, nowMilliseconds }) {
  if (typeof nowMilliseconds !== 'number') {
    throw new Error('nowMilliseconds is required for maintenance jobs.');
  }

  if (typeof repository.listExpiredPendingBookings !== 'function') {
    return { expiredBookings: 0, expiredOffers: 0 };
  }

  const cutoff = new Date(nowMilliseconds - holdTimeMs).toISOString();
  const expiredBookings = await repository.listExpiredPendingBookings(cutoff);

  for (const booking of expiredBookings) {
    const changed = await repository.compareAndSetBookingStatus(booking.reference, 'pending', 'cancelled', 'expired');
    if (!changed) continue;

    await repository.releaseSeats(booking.eventId, booking.tierId, booking.quantity);
    await waitlistService.offerNext(booking.tierId);
  }

  const expiredOffers = await waitlistService.expireOffers();

  for (const offer of expiredOffers) {
    await waitlistService.offerNext(offer.tierId);
  }

  return { expiredBookings: expiredBookings.length, expiredOffers: expiredOffers.length };
}
