import { DomainError } from './errors.js';
import { newId, newReference } from './ids.js';
import { Queue } from './waitlistQueue.js';

function ensureText(value, fieldName) {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new DomainError('VALIDATION', `${fieldName} is required.`);
  }

  return value.trim();
}

function ensurePositiveInteger(value, fieldName, { min = 1 } = {}) {
  if (!Number.isInteger(value) || value < min) {
    throw new DomainError('VALIDATION', `${fieldName} must be an integer greater than or equal to ${min}.`);
  }

  return value;
}

export function createStore() {
  return {
    events: new Map(),
    bookingsByReference: new Map(),
  };
}

export function createEvent(store, eventData = {}) {
  if (!store || !store.events || !(store.events instanceof Map)) {
    throw new DomainError('VALIDATION', 'A store is required to create an event.');
  }

  const title = ensureText(eventData.title ?? eventData.name ?? '', 'Event title');
  const city = ensureText(eventData.city ?? '', 'Event city');
  const venue = typeof eventData.venue === 'string' ? eventData.venue.trim() : '';
  const date = eventData.date ?? eventData.startsAt ?? null;

  if (date !== null && !(date instanceof Date) && Number.isNaN(new Date(date).getTime())) {
    throw new DomainError('VALIDATION', 'Event date must be a valid date.');
  }

  const id = eventData.id ?? newId();

  const event = {
    id,
    title,
    name: title,
    city,
    venue,
    date: date ? new Date(date).toISOString() : null,
    startsAt: date ? new Date(date).toISOString() : null,
    tiers: new Map(),
    waitlist: new Queue(),
    bookings: new Map(),
    status: 'draft',
    createdAt: new Date().toISOString(),
  };

  store.events.set(id, event);
  return event;
}

export function publishEvent(store, eventId) {
  if (!store || !store.events || !(store.events instanceof Map)) {
    throw new DomainError('VALIDATION', 'A valid store is required.');
  }

  const event = store.events.get(eventId);

  if (!event) {
    throw new DomainError('NOT_FOUND', `Event ${eventId} was not found.`);
  }

  if (event.tiers.size === 0) {
    throw new DomainError('INVALID_STATE', 'An event must have at least one ticket tier before it can be published.');
  }

  event.status = 'published';
  return event;
}

export function listEventSummaries(store, { publishedOnly = true } = {}) {
  if (!store || !store.events || !(store.events instanceof Map)) {
    throw new DomainError('VALIDATION', 'A valid store is required.');
  }

  return [...store.events.values()]
    .filter((event) => !publishedOnly || event.status === 'published')
    .map((event) => ({
      id: event.id,
      title: event.title ?? event.name ?? '',
      city: event.city ?? '',
      venue: event.venue ?? '',
      date: event.date ?? event.startsAt ?? null,
      startsAt: event.startsAt ?? event.date ?? null,
      status: event.status ?? 'draft',
      tierCount: event.tiers ? event.tiers.size : 0,
      minPriceCents: event.tiers && event.tiers.size > 0
        ? Math.min(...[...event.tiers.values()].map((tier) => tier.price))
        : null,
      seatsLeft: event.tiers
        ? [...event.tiers.values()].reduce((total, tier) => total + (tier.capacity - tier.sold), 0)
        : 0,
    }));
}

export function addTier(eventOrStore, eventOrId, tierData = {}) {
  let event;
  let resolvedTierData = tierData;

  if (eventOrStore && eventOrStore.events instanceof Map && eventOrId && typeof eventOrId !== 'object') {
    const store = eventOrStore;
    const eventId = eventOrId;
    event = store.events.get(eventId);

    if (!event) {
      throw new DomainError('NOT_FOUND', `Event ${eventId} was not found.`);
    }
  } else {
    event = eventOrStore;
    resolvedTierData = eventOrId ?? {};
  }

  if (!event || !(event.tiers instanceof Map)) {
    throw new DomainError('VALIDATION', 'A valid event is required to add a tier.');
  }

  const id = resolvedTierData.id ?? newId();
  const name = ensureText(resolvedTierData.name ?? '', 'Tier name');
  const price = ensurePositiveInteger(Number(resolvedTierData.price), 'Price', { min: 0 });
  const capacity = ensurePositiveInteger(Number(resolvedTierData.capacity), 'Capacity', { min: 1 });

  if (event.tiers.has(id)) {
    throw new DomainError('VALIDATION', 'Tier ID already exists on this event.');
  }

  const tier = {
    id,
    name,
    price,
    capacity,
    sold: 0,
  };

  event.tiers.set(id, tier);
  return tier;
}

function getEventAndTier(store, eventId, tierId) {
  const event = store.events.get(eventId);

  if (!event) {
    throw new DomainError('NOT_FOUND', `Event ${eventId} was not found.`);
  }

  const tier = event.tiers.get(tierId);

  if (!tier) {
    throw new DomainError('NOT_FOUND', `Tier ${tierId} was not found for event ${eventId}.`);
  }

  return { event, tier };
}

export function bookTickets(store, eventId, tierId, customerName, quantity) {
  if (!store || !store.events || !store.bookingsByReference) {
    throw new DomainError('VALIDATION', 'A valid store is required.');
  }

  const { event, tier } = getEventAndTier(store, eventId, tierId);
  const name = ensureText(customerName ?? '', 'Customer name');
  const requestedQuantity = ensurePositiveInteger(Number(quantity), 'Ticket quantity', { min: 1 });

  if (requestedQuantity > 10) {
    throw new DomainError('VALIDATION', 'A booking is limited to 10 tickets at a time.');
  }

  const remainingSeats = tier.capacity - tier.sold;

  if (requestedQuantity > remainingSeats) {
    throw new DomainError('SOLD_OUT', `Only ${remainingSeats} seats remain for ${tier.name}.`);
  }

  const booking = {
    id: newId(),
    reference: newReference(),
    eventId,
    tierId,
    customerName: name,
    quantity: requestedQuantity,
    pricePerTicket: tier.price,
    totalPrice: tier.price * requestedQuantity,
    status: 'booked',
    createdAt: new Date().toISOString(),
  };

  tier.sold += requestedQuantity;
  event.bookings.set(booking.id, booking);
  store.bookingsByReference.set(booking.reference, booking);

  return booking;
}

function offerNextWaitlistEntry(event, store) {
  if (event.waitlist.size === 0) {
    return null;
  }

  const waitingCustomer = event.waitlist.dequeue();
  const waitingTier = event.tiers.get(waitingCustomer.tierId);

  if (!waitingTier) {
    return null;
  }

  const availableSeats = waitingTier.capacity - waitingTier.sold;

  if (availableSeats <= 0) {
    event.waitlist.enqueue(waitingCustomer);
    return null;
  }

  const quantityToOffer = Math.min(waitingCustomer.quantity, availableSeats, 10);

  const offeredBooking = {
    id: newId(),
    reference: newReference(),
    eventId: event.id,
    tierId: waitingCustomer.tierId,
    customerName: waitingCustomer.customerName,
    quantity: quantityToOffer,
    pricePerTicket: waitingTier.price,
    totalPrice: waitingTier.price * quantityToOffer,
    status: 'booked',
    offeredFromWaitlist: true,
    createdAt: new Date().toISOString(),
  };

  waitingTier.sold += quantityToOffer;
  event.bookings.set(offeredBooking.id, offeredBooking);
  store.bookingsByReference.set(offeredBooking.reference, offeredBooking);

  if (waitingCustomer.quantity > quantityToOffer) {
    event.waitlist.enqueue({
      ...waitingCustomer,
      quantity: waitingCustomer.quantity - quantityToOffer,
    });
  }

  return offeredBooking;
}

export function cancelBooking(store, eventId, reference) {
  if (!store || !store.events || !store.bookingsByReference) {
    throw new DomainError('VALIDATION', 'A valid store is required.');
  }

  const event = store.events.get(eventId);

  if (!event) {
    throw new DomainError('NOT_FOUND', `Event ${eventId} was not found.`);
  }

  const booking = store.bookingsByReference.get(reference);

  if (!booking) {
    throw new DomainError('NOT_FOUND', `Booking reference ${reference} was not found.`);
  }

  if (booking.status === 'cancelled') {
    throw new DomainError('VALIDATION', `Booking ${reference} has already been cancelled.`);
  }

  const tier = event.tiers.get(booking.tierId);

  if (!tier) {
    throw new DomainError('NOT_FOUND', `Tier ${booking.tierId} was not found for this event.`);
  }

  booking.status = 'cancelled';
  tier.sold = Math.max(0, tier.sold - booking.quantity);

  const offeredBooking = offerNextWaitlistEntry(event, store);

  return {
    booking,
    offered: offeredBooking,
  };
}

export function findBookingByReference(store, reference) {
  if (!store || !store.bookingsByReference) {
    throw new DomainError('VALIDATION', 'A valid store is required.');
  }

  const booking = store.bookingsByReference.get(reference);

  if (!booking) {
    throw new DomainError('NOT_FOUND', `Booking reference ${reference} was not found.`);
  }

  return booking;
}

export function joinWaitlist(store, eventId, tierId, customerName, quantity) {
  if (!store || !store.events) {
    throw new DomainError('VALIDATION', 'A valid store is required.');
  }

  const { event, tier } = getEventAndTier(store, eventId, tierId);
  const name = ensureText(customerName ?? '', 'Customer name');
  const requestedQuantity = ensurePositiveInteger(Number(quantity), 'Ticket quantity', { min: 1 });

  if (requestedQuantity > 10) {
    throw new DomainError('VALIDATION', 'Waitlist requests are limited to 10 tickets at a time.');
  }

  if (tier.capacity - tier.sold >= requestedQuantity) {
    throw new DomainError('VALIDATION', 'There are seats available, so this customer does not need to join the waitlist.');
  }

  const waitEntry = {
    id: newId(),
    eventId,
    tierId,
    customerName: name,
    quantity: requestedQuantity,
    createdAt: new Date().toISOString(),
  };

  event.waitlist.enqueue(waitEntry);
  return waitEntry;
}
