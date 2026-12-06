import { fetchJson } from './session.js';

export async function listEvents(criteria = {}) {
  const result = await listEventsPage(criteria);
  return result.events;
}

export async function listEventsPage(criteria = {}) {
  const params = new URLSearchParams();
  if (criteria.q) params.set('q', criteria.q);
  if (criteria.city) params.set('city', criteria.city);
  if (criteria.maxPriceCents !== undefined) params.set('maxPriceCents', String(criteria.maxPriceCents));
  if (criteria.sortBy) params.set('sortBy', criteria.sortBy);
  if (criteria.limit) params.set('limit', String(criteria.limit));
  if (criteria.offset !== undefined) params.set('offset', String(criteria.offset));

  const result = await fetchJson(`/api/events?${params.toString()}`);
  return {
    events: result.events || [],
    total: Number(result.total || 0),
    limit: Number(result.limit || criteria.limit || 12),
    offset: Number(result.offset || 0),
  };
}

export async function getEvent(id) {
  const result = await fetchJson(`/api/events/${encodeURIComponent(id)}`);
  return result.event || null;
}

export async function createBooking(payload) {
  const result = await fetchJson('/api/bookings', {
    method: 'POST',
    body: JSON.stringify(payload)
  });

  const booking = result.booking;
  return {
    ...booking,
    amountCents: booking.amountCents,
    total: booking.amountCents,
    expiresAt: booking.holdUntil ? new Date(booking.holdUntil).getTime() : Date.now() + 10 * 60 * 1000
  };
}

export async function pay(reference, payment) {
  const result = await fetchJson(`/api/bookings/${encodeURIComponent(reference)}/pay`, {
    method: 'POST',
    body: JSON.stringify(payment)
  });
  return { ok: true, booking: result.booking };
}

export async function listMyBookings() {
  const result = await fetchJson('/api/bookings');
  return result.bookings || [];
}

export async function cancelBooking(reference) {
  const result = await fetchJson(`/api/bookings/${encodeURIComponent(reference)}/cancel`, {
    method: 'POST'
  });
  return result.booking;
}

export async function createEvent(payload) {
  const result = await fetchJson('/api/events', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
  return result.event;
}

export async function createTier(eventId, payload) {
  const result = await fetchJson(`/api/events/${encodeURIComponent(eventId)}/tiers`, {
    method: 'POST',
    body: JSON.stringify(payload)
  });
  return result.tier;
}

export async function publishEvent(eventId) {
  const result = await fetchJson(`/api/events/${encodeURIComponent(eventId)}/publish`, {
    method: 'POST'
  });
  return result.event;
}

export async function unpublishEvent(eventId) {
  const result = await fetchJson(`/api/events/${encodeURIComponent(eventId)}/unpublish`, {
    method: 'POST'
  });
  return result.event;
}

export async function signup(payload) {
  const result = await fetchJson('/api/auth/signup', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
  return result;
}

export async function login(payload) {
  const result = await fetchJson('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
  return result;
}

export async function getCurrentUser() {
  const result = await fetchJson('/api/auth/me');
  return result.user;
}

export async function previewCancellation(reference) {
  const result = await fetchJson(`/api/bookings/${encodeURIComponent(reference)}/cancellation-preview`);
  return result.cancellationDetails;
}

export async function joinWaitlist(payload) {
  const result = await fetchJson('/api/waitlist', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
  return result.waitlistEntry;
}

export async function acceptWaitlistOffer(offerId) {
  const result = await fetchJson(`/api/waitlist/offers/${encodeURIComponent(offerId)}/accept`, {
    method: 'POST'
  });
  return result;
}

export async function listWaitlistOffers() {
  const result = await fetchJson('/api/waitlist/offers');
  return result.offers || [];
}

export async function listMyEvents() {
  const result = await fetchJson('/api/my/events');
  return result.events || [];
}

export async function updateEvent(eventId, payload) {
  const result = await fetchJson(`/api/events/${encodeURIComponent(eventId)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  return result.event;
}

export async function updateTier(eventId, tierId, payload) {
  const result = await fetchJson(`/api/events/${encodeURIComponent(eventId)}/tiers/${encodeURIComponent(tierId)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  return result.tier;
}

export async function listMyAttendees() {
  const result = await fetchJson('/api/my/attendees');
  return result.registrations || [];
}
