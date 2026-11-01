import { fetchJson, authHeaders } from './session.js';

export async function listEvents(criteria = {}) {
  const params = new URLSearchParams();
  if (criteria.q) params.set('q', criteria.q);
  if (criteria.city) params.set('city', criteria.city);
  if (criteria.maxPriceCents !== undefined) params.set('maxPriceCents', String(criteria.maxPriceCents));
  if (criteria.sortBy) params.set('sortBy', criteria.sortBy);

  const result = await fetchJson(`/api/events?${params.toString()}`);
  return result.events || [];
}

export async function getEvent(id) {
  const result = await fetchJson(`/api/events/${id}`);
  return result.event || null;
}

export async function createBooking(payload) {
  const result = await fetchJson('/api/bookings', {
    method: 'POST',
    body: JSON.stringify(payload),
    headers: authHeaders(),
  });
  return result.booking;
}

export async function pay(reference, payment) {
  const result = await fetchJson(`/api/bookings/${reference}/pay`, {
    method: 'POST',
    body: JSON.stringify(payment),
    headers: authHeaders(),
  });
  return { ok: true, booking: result.booking };
}

export function getMockEvents() {
  return [];
}
