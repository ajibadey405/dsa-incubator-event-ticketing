import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { calculateRefund } from '../src/domain/refundPolicy.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const now = Date.UTC(2026, 11, 1, 12, 0, 0);

function refundBefore(distanceMs) {
  return calculateRefund({
    amountCents: 2501,
    startsAt: new Date(now + distanceMs).toISOString(),
    now: new Date(now).toISOString()
  });
}

describe('Build 8 refund policy', () => {
  it('refunds 100% at exactly 7 days', () => {
    assert.equal(refundBefore(7 * DAY_MS).refundCents, 2501);
  });

  it('refunds 100% for more than 7 days but 50% below 7 days', () => {
    assert.equal(refundBefore(6 * DAY_MS + 23 * 60 * 60 * 1000).refundCents, 1250);
  });

  it('refunds 50% at exactly 2 days', () => {
    assert.equal(refundBefore(2 * DAY_MS).refundCents, 1250);
  });

  it('refunds 0% below 2 days', () => {
    assert.equal(refundBefore(DAY_MS + 23 * 60 * 60 * 1000).refundCents, 0);
  });

  it('throws EVENT_STARTED at or after the event start', () => {
    assert.throws(
      () => calculateRefund({ amountCents: 2500, startsAt: new Date(now).toISOString(), now: new Date(now).toISOString() }),
      (error) => error.code === 'EVENT_STARTED'
    );
  });
});
