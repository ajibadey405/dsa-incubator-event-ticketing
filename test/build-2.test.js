import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { DomainError } from '../src/domain/errors.js';
import {
  createEvent,
  createStore,
  addTier,
  publishEvent,
  listEventSummaries,
  bookTickets,
} from '../src/domain/inventory.js';
import { filterEvents, sortEvents, searchEvents } from '../src/domain/eventSearch.js';
import { mergeSort } from '../src/domain/sorting.js';

const throwsCode = (fn, code) => {
  assert.throws(fn, (error) => error instanceof DomainError && error.code === code);
};

const titles = (events) => events.map((event) => event.title);

describe('Build 2: event creation and tiers', () => {
  it('S02: creates a draft event and keeps it off the public list', () => {
    const store = createStore();
    const event = createEvent(store, {
      title: 'Lagos Tech Meetup',
      city: 'Lagos',
      venue: 'Lekki Hall',
      date: '2026-12-05T17:00:00Z',
    });

    assert.equal(event.status, 'draft');
    assert.ok(event.id);
    assert.equal(listEventSummaries(store).length, 0);
  });

  it('S02: rejects missing title, city, and bad dates', () => {
    const store = createStore();

    throwsCode(() => createEvent(store, { title: ' ', city: 'Lagos', date: '2026-12-05T17:00:00Z' }), 'VALIDATION');
    throwsCode(() => createEvent(store, { title: 'Lagos Tech Meetup', city: ' ', date: '2026-12-05T17:00:00Z' }), 'VALIDATION');
    throwsCode(() => createEvent(store, { title: 'Lagos Tech Meetup', city: 'Lagos', date: 'nope' }), 'VALIDATION');
  });

  it('S03: adds a tier to a draft event', () => {
    const store = createStore();
    const event = createEvent(store, { title: 'Lagos Tech Meetup', city: 'Lagos', date: '2026-12-05T17:00:00Z' });
    const tier = addTier(event, { name: 'General', price: 500000, capacity: 100 });

    assert.equal(tier.name, 'General');
    assert.equal(tier.price, 500000);
    assert.equal(tier.capacity, 100);
    assert.equal(tier.sold, 0);
  });

  it('S03: rejects invalid tier data', () => {
    const store = createStore();
    const event = createEvent(store, { title: 'A', city: 'Lagos', date: '2026-12-05T17:00:00Z' });

    throwsCode(() => addTier(event, { name: 'General', price: 19.99, capacity: 10 }), 'VALIDATION');
    throwsCode(() => addTier(event, { name: 'General', price: 5000, capacity: 0 }), 'VALIDATION');
  });

  it('S03: rejects a tier for a missing event id', () => {
    const store = createStore();
    const event = createEvent(store, { title: 'A', city: 'Lagos', date: '2026-12-05T17:00:00Z' });

    throwsCode(() => addTier(undefined, { name: 'General', price: 5000, capacity: 10 }), 'VALIDATION');
    throwsCode(() => addTier({ tiers: null }, { name: 'General', price: 5000, capacity: 10 }), 'VALIDATION');
    assert.doesNotThrow(() => addTier(event, { name: 'General', price: 5000, capacity: 10 }));
  });
});

describe('Build 2: publishing and summaries', () => {
  it('S04: publishes only when an event has tiers and hides drafts from the public list', () => {
    const store = createStore();
    const event = createEvent(store, { title: 'Published Event', city: 'Abuja', date: '2026-12-06T12:00:00Z' });
    const draft = createEvent(store, { title: 'Draft Event', city: 'Kano', date: '2026-12-07T12:00:00Z' });

    throwsCode(() => publishEvent(store, draft.id), 'INVALID_STATE');
    addTier(event, { name: 'General', price: 1500, capacity: 25 });
    assert.equal(publishEvent(store, event.id).status, 'published');

    const summaries = listEventSummaries(store);
    assert.deepEqual(titles(summaries), ['Published Event']);
    assert.equal(listEventSummaries(store, { publishedOnly: false }).length, 2);
  });

  it('S04: public list excludes drafts even when the store contains both published and draft events', () => {
    const store = createStore();
    const published = createEvent(store, { title: 'One', city: 'Lagos', date: '2026-12-09T18:00:00Z' });
    const draft = createEvent(store, { title: 'Two', city: 'Abuja', date: '2026-12-10T18:00:00Z' });
    addTier(published, { name: 'General', price: 2000, capacity: 20 });
    publishEvent(store, published.id);

    const all = listEventSummaries(store, { publishedOnly: false });
    const publicOnly = listEventSummaries(store, { publishedOnly: true });

    assert.deepEqual(titles(all), ['One', 'Two']);
    assert.deepEqual(titles(publicOnly), ['One']);
  });
});

describe('Build 2: search, filter, and sort', () => {
  const makeEvent = (store, title, city, startsAt, tiers, { publish = true } = {}) => {
    const event = createEvent(store, { title, city, venue: `${city} Hall`, date: startsAt });
    const created = tiers.map((tier) => addTier(event, tier));
    if (publish) publishEvent(store, event.id);
    return { event, created };
  };

  it('S05: filters by text, city, price, and date range, and keeps the original list unchanged', () => {
    const store = createStore();
    const jazz = makeEvent(store, 'Lagos Tech Meetup', 'Lagos', '2026-12-10T19:00:00Z', [{ name: 'GA', price: 3000, capacity: 50 }]);
    const summit = makeEvent(store, 'Abuja Jazz Night', 'Abuja', '2026-12-05T09:00:00Z', [
      { name: 'GA', price: 10000, capacity: 100 },
      { name: 'VIP', price: 25000, capacity: 10 },
    ]);
    const fair = makeEvent(store, 'Food Fair', 'Lagos', '2026-12-05T12:00:00Z', [{ name: 'Entry', price: 0, capacity: 500 }]);
    const soldOut = makeEvent(store, 'Sold Out Gig', 'Ibadan', '2026-12-20T20:00:00Z', [{ name: 'GA', price: 5000, capacity: 2 }]);
    bookTickets(store, soldOut.event.id, soldOut.created[0].id, 'Ada', 2);

    const summaries = listEventSummaries(store);
    const before = [...summaries.map((event) => event.title)];

    assert.deepEqual(titles(filterEvents(summaries, { q: 'JAZZ' })), ['Abuja Jazz Night']);
    assert.deepEqual(titles(filterEvents(summaries, { city: 'lagos' })).sort(), ['Food Fair', 'Lagos Tech Meetup']);
    assert.deepEqual(titles(filterEvents(summaries, { maxPriceCents: 3000 })).sort(), ['Food Fair', 'Lagos Tech Meetup']);
    assert.deepEqual(titles(filterEvents(summaries, { from: '2026-12-05', to: '2026-12-05' })).sort(), ['Abuja Jazz Night', 'Food Fair']);
    assert.deepEqual(titles(filterEvents(summaries, { onlyAvailable: true })).sort(), ['Abuja Jazz Night', 'Food Fair', 'Lagos Tech Meetup']);
    assert.deepEqual(titles(summaries), before);
  });

  it('S05: rejects invalid dates, invalid prices, and unknown sort keys', () => {
    const store = createStore();
    const event = createEvent(store, { title: 'Sample', city: 'Lagos', date: '2026-12-05T17:00:00Z' });
    addTier(event, { name: 'General', price: 5000, capacity: 5 });
    const summaries = listEventSummaries(store);

    throwsCode(() => filterEvents(summaries, { from: 'not-a-date' }), 'VALIDATION');
    throwsCode(() => filterEvents(summaries, { maxPriceCents: -5 }), 'VALIDATION');
    throwsCode(() => sortEvents(summaries, 'unknown'), 'VALIDATION');
  });

  it('S05: sorts by date, price, and availability, and is stable', () => {
    const store = createStore();
    const eventA = makeEvent(store, 'Alpha', 'Lagos', '2026-12-05T17:00:00Z', [{ name: 'GA', price: 5000, capacity: 10 }]);
    const eventB = makeEvent(store, 'Bravo', 'Abuja', '2026-12-05T12:00:00Z', [{ name: 'GA', price: 5000, capacity: 2 }]);
    const eventC = makeEvent(store, 'Charlie', 'Kano', '2026-12-06T10:00:00Z', [{ name: 'GA', price: 1000, capacity: 4 }]);

    const summaries = listEventSummaries(store);

    assert.deepEqual(titles(sortEvents(summaries, 'date')), ['Bravo', 'Alpha', 'Charlie']);
    assert.deepEqual(titles(sortEvents(summaries, 'price')), ['Charlie', 'Alpha', 'Bravo']);
    assert.deepEqual(titles(sortEvents(summaries, 'availability')), ['Alpha', 'Charlie', 'Bravo']);

    const unstable = [
      { id: 'b', title: 'Bravo', startsAt: '2026-12-05T00:00:00Z' },
      { id: 'a', title: 'Alpha', startsAt: '2026-12-05T00:00:00Z' },
    ];
    const sorted = mergeSort(unstable, (left, right) => {
      if (left.startsAt < right.startsAt) return -1;
      if (left.startsAt > right.startsAt) return 1;
      return 0;
    });
    assert.deepEqual(sorted.map((entry) => entry.id), ['b', 'a']);

    const original = [...summaries.map((event) => event.title)];
    sortEvents(summaries, 'price');
    assert.deepEqual(titles(summaries), original);
  });

  it('S05: empty lists are accepted and searchEvents applies filtering then sorting', () => {
    assert.deepEqual(filterEvents([], { city: 'lagos' }), []);
    assert.deepEqual(sortEvents([], 'date'), []);

    const store = createStore();
    const eventOne = createEvent(store, { title: 'Lagos Night', city: 'Lagos', date: '2026-12-20T19:00:00Z' });
    const eventTwo = createEvent(store, { title: 'Abuja Night', city: 'Abuja', date: '2026-12-19T19:00:00Z' });
    addTier(eventOne, { name: 'GA', price: 1000, capacity: 10 });
    addTier(eventTwo, { name: 'GA', price: 5000, capacity: 20 });
    publishEvent(store, eventOne.id);
    publishEvent(store, eventTwo.id);

    const summaries = listEventSummaries(store);
    assert.deepEqual(titles(searchEvents(summaries, { city: 'lagos' }, 'date')), ['Lagos Night']);
  });
});

describe('Build 2: ticket booking rules', () => {
  it('S06: books tickets, leaves seats behind, and rejects oversells', () => {
    const store = createStore();
    const event = createEvent(store, { title: 'Concert', city: 'Lagos', date: '2026-12-05T18:00:00Z' });
    const tier = addTier(event, { name: 'General', price: 5000, capacity: 3 });
    const booking = bookTickets(store, event.id, tier.id, 'Ada', 2);

    assert.equal(booking.quantity, 2);
    assert.equal(booking.totalPrice, 10000);
    assert.equal(booking.status, 'booked');
    assert.equal(tier.sold, 2);

    throwsCode(() => bookTickets(store, event.id, tier.id, 'Bayo', 2), 'SOLD_OUT');
    assert.equal(tier.sold, 2);
  });

  it('S06: validates quantity values and absent event or tier ids', () => {
    const store = createStore();
    const event = createEvent(store, { title: 'Concert', city: 'Lagos', date: '2026-12-05T18:00:00Z' });
    const tier = addTier(event, { name: 'General', price: 5000, capacity: 3 });

    for (const bad of [0, -1, 1.5, 11]) {
      throwsCode(() => bookTickets(store, event.id, tier.id, 'Ada', bad), 'VALIDATION');
    }

    throwsCode(() => bookTickets(store, 'missing-event', tier.id, 'Ada', 1), 'NOT_FOUND');
    throwsCode(() => bookTickets(store, event.id, 'missing-tier', 'Ada', 1), 'NOT_FOUND');
  });
});
