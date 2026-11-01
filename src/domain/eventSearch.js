import { DomainError } from './errors.js';
import { mergeSort } from './sorting.js';

export function summarizeEvent(event, tiers = []) {
  const tierList = Array.isArray(tiers) ? tiers : [...tiers.values()];
  const priceValues = tierList.map((tier) => Number(tier.price ?? tier.priceCents ?? 0)).filter(Number.isFinite);

  return {
    id: event.id,
    title: event.title ?? event.name ?? '',
    city: event.city ?? '',
    venue: event.venue ?? '',
    startsAt: event.startsAt ?? event.date ?? null,
    date: event.startsAt ?? event.date ?? null,
    status: event.status ?? 'draft',
    tierCount: tierList.length,
    minPriceCents: tierList.length ? Math.min(...priceValues) : null,
    seatsLeft: tierList.reduce((total, tier) => total + ((Number(tier.capacity) || 0) - (Number(tier.sold) || 0)), 0),
  };
}

function parseDate(value, fieldName, { endOfDay = false } = {}) {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }

  const text = String(value);
  const time = new Date(text).getTime();

  if (Number.isNaN(time)) {
    throw new DomainError('VALIDATION', `${fieldName} must be a valid date.`);
  }

  const isDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(text);
  return endOfDay && isDateOnly ? time + 24 * 60 * 60 * 1000 - 1 : time;
}

function compareText(left, right) {
  const a = String(left ?? '');
  const b = String(right ?? '');
  return a < b ? -1 : a > b ? 1 : 0;
}

const byTitleThenId = (left, right) =>
  compareText(left.title.toLowerCase(), right.title.toLowerCase()) || compareText(left.id, right.id);

const SORTERS = {
  date: (left, right) => compareText(left.startsAt, right.startsAt) || byTitleThenId(left, right),
  price: (left, right) => {
    const leftPrice = left.minPriceCents ?? Number.POSITIVE_INFINITY;
    const rightPrice = right.minPriceCents ?? Number.POSITIVE_INFINITY;
    return (leftPrice === rightPrice ? 0 : leftPrice < rightPrice ? -1 : 1) || byTitleThenId(left, right);
  },
  availability: (left, right) => Number(right.seatsLeft) - Number(left.seatsLeft) || byTitleThenId(left, right),
};

export function filterEvents(summaries, { q, city, from, to, maxPriceCents, onlyAvailable } = {}) {
  const queryText = q?.trim().toLowerCase();
  const wantedCity = city?.trim().toLowerCase();
  const fromTime = from !== undefined ? parseDate(from, 'from') : undefined;
  const toTime = to !== undefined ? parseDate(to, 'to', { endOfDay: true }) : undefined;

  if (maxPriceCents !== undefined && (!Number.isInteger(maxPriceCents) || maxPriceCents < 0)) {
    throw new DomainError('VALIDATION', 'maxPriceCents must be a whole number of cents.');
  }

  return summaries.filter((event) => {
    if (queryText && !`${event.title ?? ''} ${event.venue ?? ''}`.toLowerCase().includes(queryText)) {
      return false;
    }

    if (wantedCity && (event.city ?? '').toLowerCase() !== wantedCity) {
      return false;
    }

    const startsAt = new Date(event.startsAt ?? event.date ?? 0).getTime();
    if (fromTime !== undefined && startsAt < fromTime) {
      return false;
    }

    if (toTime !== undefined && startsAt > toTime) {
      return false;
    }

    if (maxPriceCents !== undefined && (event.minPriceCents === null || event.minPriceCents > maxPriceCents)) {
      return false;
    }

    if (onlyAvailable && Number(event.seatsLeft) <= 0) {
      return false;
    }

    return true;
  });
}

export function sortEvents(summaries, sortBy = 'date') {
  if (!Object.prototype.hasOwnProperty.call(SORTERS, sortBy)) {
    throw new DomainError('VALIDATION', `sortBy must be one of: ${Object.keys(SORTERS).join(', ')}`);
  }

  return mergeSort(summaries, SORTERS[sortBy]);
}

export function searchEvents(summaries, criteria = {}, sortBy = 'date') {
  return sortEvents(filterEvents(summaries, criteria), sortBy);
}
