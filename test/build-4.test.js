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

  it('rejects declined and repeated payments and protects ownership', async () => {
    const app = createApp();
    await new Promise((resolve) => app.listen(0, resolve));

    const event = await request(app, '/api/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Payment Test', city: 'Lagos', venue: 'Test Hall', date: '2026-12-20T18:00:00Z' }),
    });
    const tier = await request(app, `/api/events/${event.json.event.id}/tiers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Standard', price: 3000, capacity: 10 }),
    });
    await request(app, `/api/events/${event.json.event.id}/publish`, { method: 'POST' });

    const booking = await request(app, '/api/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': 'owner-1' },
      body: JSON.stringify({ eventId: event.json.event.id, tierId: tier.json.tier.id, quantity: 1 }),
    });
    assert.equal(booking.status, 201);

    const declined = await request(app, `/api/bookings/${booking.json.booking.reference}/pay`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': 'owner-1' },
      body: JSON.stringify({ cardNumber: 'FAIL1111111111111', cardholderName: 'Test User' }),
    });
    assert.equal(declined.status, 402);
    assert.equal(declined.json.error.code, 'PAYMENT_DECLINED');

    const wrongOwner = await request(app, `/api/bookings/${booking.json.booking.reference}/pay`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': 'other-user' },
      body: JSON.stringify({ cardNumber: '4111111111111111', cardholderName: 'Other User' }),
    });
    assert.equal(wrongOwner.status, 404);
    assert.equal(wrongOwner.json.error.code, 'NOT_FOUND');

    const paid = await request(app, `/api/bookings/${booking.json.booking.reference}/pay`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': 'owner-1' },
      body: JSON.stringify({ cardNumber: '4111111111111111', cardholderName: 'Test User' }),
    });
    assert.equal(paid.status, 200);

    const repeated = await request(app, `/api/bookings/${booking.json.booking.reference}/pay`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': 'owner-1' },
      body: JSON.stringify({ cardNumber: '4111111111111111', cardholderName: 'Test User' }),
    });
    assert.equal(repeated.status, 400);
    assert.equal(repeated.json.error.code, 'INVALID_TRANSITION');

    app.close();
  });

  it('cancels only an unpaid owned booking', async () => {
    const app = createApp();
    await new Promise((resolve) => app.listen(0, resolve));

    const event = await request(app, '/api/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Cancel Test', city: 'Abuja', venue: 'Arena', date: '2026-12-21T18:00:00Z' }),
    });
    const tier = await request(app, `/api/events/${event.json.event.id}/tiers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'General', price: 1000, capacity: 3 }),
    });

    const booking = await request(app, '/api/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': 'cancel-owner' },
      body: JSON.stringify({ eventId: event.json.event.id, tierId: tier.json.tier.id, quantity: 1 }),
    });

    const cancelled = await request(app, `/api/bookings/${booking.json.booking.reference}/cancel`, {
      method: 'POST',
      headers: { 'x-user-id': 'cancel-owner' },
    });
    assert.equal(cancelled.status, 200);
    assert.equal(cancelled.json.booking.status, 'cancelled');

    const tierDetail = await request(app, `/api/events/${event.json.event.id}`);
    const tierState = tierDetail.json.event.tiers.find((item) => item.id === tier.json.tier.id);
    assert.equal(tierState.sold, 0);

    app.close();
  });
});
