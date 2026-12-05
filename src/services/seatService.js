export function createSeatService(repository) {
  return {
    async releaseAndOffer({ eventId, tierId, quantity }) {
      await repository.releaseSeats(eventId, tierId, quantity);
      return true;
    }
  };
}
