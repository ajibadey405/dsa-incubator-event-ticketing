import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { getEventById, listPublishedEvents } from '../public/js/mockData.js';

describe('Build 6 mock frontend data', () => {
  it('lists and filters published events', () => {
    const lagos = listPublishedEvents({ city: 'Lagos', sortBy: 'price' });
    assert.equal(lagos.length, 1);
    assert.equal(lagos[0].city, 'Lagos');

    const unavailable = listPublishedEvents({ maxPriceCents: 10000 });
    assert.equal(unavailable.length, 0);
  });

  it('marks sold-out tiers and limits seat availability', () => {
    const event = getEventById('evt-1');
    const vip = event.tiers.find((tier) => tier.id === 'tier-2');
    const general = event.tiers.find((tier) => tier.id === 'tier-1');

    assert.equal(vip.capacity - vip.sold, 0);
    assert.equal(general.capacity - general.sold, 70);
  });

  it('provides an event detail for the selected tier', () => {
    const event = getEventById('evt-3');
    const tier = event.tiers.find((item) => item.id === 'tier-6');

    assert.equal(event.title, 'Port Harcourt Startup Night');
    assert.equal(tier.name, 'General');
  });
});
