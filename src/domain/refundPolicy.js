import { DomainError } from './errors.js';

const DAY_MS = 24 * 60 * 60 * 1000;

export function calculateRefund({ amountCents, startsAt, now }) {
  const amount = Number(amountCents);
  const startTime = typeof startsAt === 'string' || startsAt instanceof String
    ? new Date(startsAt).getTime()
    : new Date(startsAt).getTime();
  const nowTime = typeof now === 'number'
    ? now
    : new Date(now).getTime();

  if (!Number.isInteger(amount) || amount < 0) {
    throw new DomainError('VALIDATION', 'amountCents must be a non-negative integer.');
  }
  if (!Number.isFinite(startTime) || !Number.isFinite(nowTime)) {
    throw new DomainError('VALIDATION', 'startsAt and now must be valid dates.');
  }
  if (nowTime >= startTime) {
    throw new DomainError('EVENT_STARTED', 'The event has already started.');
  }

  const remainingMs = startTime - nowTime;
  let refundCents;

  if (remainingMs >= 7 * DAY_MS) {
    refundCents = amount;
  } else if (remainingMs >= 2 * DAY_MS) {
    refundCents = Math.floor(amount / 2);
  } else {
    refundCents = 0;
  }

  return {
    refundCents,
    percentage: refundCents === amount ? 100 : refundCents === 0 ? 0 : 50
  };
}
