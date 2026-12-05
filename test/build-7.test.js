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

describe('Build 7 auth and authorization', () => {
  it('signs up and logs in as an attendee', async () => {
    const app = createApp();
    await new Promise((resolve) => app.listen(0, resolve));

    const signup = await request(app, '/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Ada', email: 'ada@example.com', password: 'secret123', role: 'attendee' }),
    });

    assert.equal(signup.status, 201);
    assert.equal(signup.json.user.email, 'ada@example.com');
    assert.equal(signup.json.user.role, 'attendee');
    assert.ok(signup.json.token);

    const login = await request(app, '/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'ada@example.com', password: 'secret123' }),
    });

    assert.equal(login.status, 200);
    assert.ok(login.json.token);
    assert.equal(login.json.user.email, 'ada@example.com');

    app.close();
  });

  it('rejects duplicate emails and invalid credentials', async () => {
    const app = createApp();
    await new Promise((resolve) => app.listen(0, resolve));

    await request(app, '/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Ada', email: 'duplicate@example.com', password: 'secret123', role: 'attendee' }),
    });

    const duplicate = await request(app, '/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Ada', email: 'duplicate@example.com', password: 'secret123', role: 'attendee' }),
    });

    assert.equal(duplicate.status, 409);
    assert.equal(duplicate.json.error.code, 'EMAIL_TAKEN');

    const badLogin = await request(app, '/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'missing@example.com', password: 'wrongpass' }),
    });

    assert.equal(badLogin.status, 401);
    assert.equal(badLogin.json.error.code, 'INVALID_CREDENTIALS');

    app.close();
  });

  it('rejects missing, bad, and expired tokens', async () => {
    const app = createApp();
    await new Promise((resolve) => app.listen(0, resolve));

    const signup = await request(app, '/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Sam', email: 'sam@example.com', password: 'secret123', role: 'organizer' }),
    });

    const noToken = await request(app, '/api/auth/me');
    assert.equal(noToken.status, 401);
    assert.equal(noToken.json.error.code, 'UNAUTHENTICATED');

    const badToken = await request(app, '/api/auth/me', {
      headers: { Authorization: 'Bearer not-a-real-token' },
    });
    assert.equal(badToken.status, 401);
    assert.equal(badToken.json.error.code, 'UNAUTHENTICATED');

    const expiredToken = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiI1Iiwicm9sZSI6Im9yZ2FuaXplciIsImVtYWlsIjoic2FtQGV4YW1wbGUuY29tIiwiaWF0IjoxNzAwMDAwMDAwLCJleHAiOjE3MDAwMDAwMDB9.aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
    const expired = await request(app, '/api/auth/me', {
      headers: { Authorization: `Bearer ${expiredToken}` },
    });
    assert.equal(expired.status, 401);
    assert.equal(expired.json.error.code, 'UNAUTHENTICATED');

    const good = await request(app, '/api/auth/me', {
      headers: { Authorization: `Bearer ${signup.json.token}` },
    });
    assert.equal(good.status, 200);
    assert.equal(good.json.user.email, 'sam@example.com');

    app.close();
  });

  it('requires organizers for event creation and blocks wrong-role requests', async () => {
    const app = createApp();
    await new Promise((resolve) => app.listen(0, resolve));

    const organizer = await request(app, '/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Org', email: 'org@example.com', password: 'secret123', role: 'organizer' }),
    });

    const attendee = await request(app, '/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Att', email: 'att@example.com', password: 'secret123', role: 'attendee' }),
    });

    const forbidden = await request(app, '/api/events', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${attendee.json.token}`,
      },
      body: JSON.stringify({ title: 'Bad event', city: 'Lagos', venue: 'Arena', date: '2026-12-12T16:00:00Z' }),
    });

    assert.equal(forbidden.status, 403);
    assert.equal(forbidden.json.error.code, 'FORBIDDEN');

    const created = await request(app, '/api/events', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${organizer.json.token}`,
      },
      body: JSON.stringify({ title: 'Good event', city: 'Lagos', venue: 'Arena', date: '2026-12-12T16:00:00Z' }),
    });

    assert.equal(created.status, 201);
    assert.equal(created.json.event.title, 'Good event');

    app.close();
  });

  it('prevents an attendee from reading another attendee booking', async () => {
    const app = createApp();
    await new Promise((resolve) => app.listen(0, resolve));

    const organizer = await request(app, '/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Org', email: 'org2@example.com', password: 'secret123', role: 'organizer' }),
    });

    const attendeeA = await request(app, '/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'A', email: 'A@example.com', password: 'secret123', role: 'attendee' }),
    });

    const attendeeB = await request(app, '/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'B', email: 'B@example.com', password: 'secret123', role: 'attendee' }),
    });

    const makeEvent = await request(app, '/api/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${organizer.json.token}` },
      body: JSON.stringify({ title: 'Event A', city: 'Abuja', venue: 'Center', date: '2026-12-15T18:00:00Z' }),
    });
    const eventId = makeEvent.json.event.id;

    const createTier = await request(app, `/api/events/${eventId}/tiers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${organizer.json.token}` },
      body: JSON.stringify({ name: 'Standard', price: 2000, capacity: 20 }),
    });
    await request(app, `/api/events/${eventId}/publish`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${organizer.json.token}` },
    });

    const booking = await request(app, '/api/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${attendeeA.json.token}` },
      body: JSON.stringify({ eventId, tierId: createTier.json.tier.id, quantity: 1 }),
    });

    const fail = await request(app, `/api/bookings/${booking.json.booking.reference}/pay`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${attendeeB.json.token}`,
      },
      body: JSON.stringify({ cardNumber: '4111111111111111', cardholderName: 'B' }),
    });

    assert.equal(fail.status, 404);
    assert.equal(fail.json.error.code, 'NOT_FOUND');

    app.close();
  });

  it('blocks cross-organizer event changes and returns only the attendee own bookings', async () => {
    const app = createApp();
    await new Promise((resolve) => app.listen(0, resolve));

    const organizerA = await request(app, '/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'A', email: 'owner-a@example.com', password: 'secret123', role: 'organizer' }),
    });
    const organizerB = await request(app, '/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'B', email: 'owner-b@example.com', password: 'secret123', role: 'organizer' }),
    });

    const event = await request(app, '/api/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${organizerA.json.token}` },
      body: JSON.stringify({ title: 'Owned event', city: 'Lagos', venue: 'Hall', date: '2026-12-20T18:00:00Z' }),
    });

    const tier = await request(app, `/api/events/${event.json.event.id}/tiers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${organizerA.json.token}` },
      body: JSON.stringify({ name: 'General', price: 1000, capacity: 5 }),
    });

    const forbiddenTier = await request(app, `/api/events/${event.json.event.id}/tiers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${organizerB.json.token}` },
      body: JSON.stringify({ name: 'Forbidden tier', price: 2000, capacity: 5 }),
    });
    assert.equal(forbiddenTier.status, 403);

    const attendeeA = await request(app, '/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Attendee A', email: 'ticket-a@example.com', password: 'secret123', role: 'attendee' }),
    });
    const attendeeB = await request(app, '/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Attendee B', email: 'ticket-b@example.com', password: 'secret123', role: 'attendee' }),
    });

    await request(app, `/api/events/${event.json.event.id}/publish`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${organizerA.json.token}` },
    });

    const bookingA = await request(app, '/api/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${attendeeA.json.token}` },
      body: JSON.stringify({ eventId: event.json.event.id, tierId: tier.json.tier.id, quantity: 1 }),
    });

    await request(app, '/api/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${attendeeB.json.token}` },
      body: JSON.stringify({ eventId: event.json.event.id, tierId: tier.json.tier.id, quantity: 1 }),
    });

    const listA = await request(app, '/api/bookings', {
      headers: { Authorization: `Bearer ${attendeeA.json.token}` },
    });

    assert.equal(listA.status, 200);
    assert.equal(listA.json.bookings.length, 1);
    assert.equal(listA.json.bookings[0].reference, bookingA.json.booking.reference);

    app.close();
  });

  it('ignores x-user-id and blocks an organizer from changing another organizer event', async () => {
    const app = createApp();
    await new Promise((resolve) => app.listen(0, resolve));

    const organizerA = await request(app, '/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'A', email: 'owner-a@example.com', password: 'secret123', role: 'organizer' }),
    });
    const organizerB = await request(app, '/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'B', email: 'owner-b@example.com', password: 'secret123', role: 'organizer' }),
    });

    const xHeaderOnly = await request(app, '/api/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': 'fake-organizer' },
      body: JSON.stringify({ title: 'No token event', city: 'Lagos', venue: 'Hall', date: '2026-12-16T18:00:00Z' }),
    });
    assert.equal(xHeaderOnly.status, 401);

    const ownedEvent = await request(app, '/api/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${organizerA.json.token}` },
      body: JSON.stringify({ title: 'Owned event', city: 'Lagos', venue: 'Hall', date: '2026-12-16T18:00:00Z' }),
    });

    const forbiddenTier = await request(app, `/api/events/${ownedEvent.json.event.id}/tiers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${organizerB.json.token}` },
      body: JSON.stringify({ name: 'General', price: 1000, capacity: 10 }),
    });

    assert.equal(forbiddenTier.status, 403);
    assert.equal(forbiddenTier.json.error.code, 'FORBIDDEN');

    app.close();
  });
});
