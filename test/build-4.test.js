import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { createApp } from '../src/http/app.js';

async function request(server, path, options = {}) {
  const response = await fetch(`http://127.0.0.1:${server.address().port}${path}`, options);
  const text = await response.text();
  return {
    status: response.status,
    json: text ? JSON.parse(text) : null,
    text,
  };
}

describe('Build 4 API', () => {
  it('creates and publishes an event, and lists it', async () => {
    const app = createApp();
    await new Promise((resolve) => app.listen(0, resolve));

    const createEvent = await request(app, '/api/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Lagos Tech Meetup', city: 'Lagos', venue: 'Lekki Hall', date: '2026-12-05T17:00:00Z' }),
    });

    assert.equal(createEvent.status, 201);
    const eventId = createEvent.json.event.id;

    const createTier = await request(app, `/api/events/${eventId}/tiers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'General', price: 5000, capacity: 100 }),
    });

    assert.equal(createTier.status, 201);
    const tierId = createTier.json.tier.id;

    const publish = await request(app, `/api/events/${eventId}/publish`, { method: 'POST' });
    assert.equal(publish.status, 200);

    const list = await request(app, '/api/events?city=Lagos&sortBy=date');
    assert.equal(list.status, 200);
    assert.equal(list.json.events.length, 1);

    app.close();
  });

  it('books and pays a booking as the same user', async () => {
    const app = createApp();
    await new Promise((resolve) => app.listen(0, resolve));

    const event = await request(app, '/api/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Concert', city: 'Abuja', venue: 'Central Hall', date: '2026-12-11T18:30:00Z' }),
    });
    const eventId = event.json.event.id;

    const tier = await request(app, `/api/events/${eventId}/tiers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'VIP', price: 2500, capacity: 5 }),
    });
    await request(app, `/api/events/${eventId}/publish`, { method: 'POST' });

    const booking = await request(app, '/api/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ eventId, tierId: tier.json.tier.id, userId: 'user-1', quantity: 2 }),
    });

    assert.equal(booking.status, 201);
    const reference = booking.json.booking.reference;

    const pay = await request(app, `/api/bookings/${reference}/pay`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': 'user-1',
      },
      body: JSON.stringify({ cardNumber: '4111111111111111', cardholderName: 'Ada Lovelace' }),
    });

    assert.equal(pay.status, 200);
    assert.equal(pay.json.booking.status, 'paid');

    app.close();
  });
});
