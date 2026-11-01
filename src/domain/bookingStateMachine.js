import { DomainError } from './errors.js';

export const BOOKING_STATES = Object.freeze({
  pending: 'pending',
  paid: 'paid',
  cancelled: 'cancelled',
  refunded: 'refunded',
  checked_in: 'checked_in',
});

const ALLOWED_TRANSITIONS = Object.freeze({
  pending: new Set(['paid', 'cancelled']),
  paid: new Set(['checked_in', 'refunded', 'cancelled']),
  cancelled: new Set(),
  refunded: new Set(),
  checked_in: new Set(),
});

export function canTransition(fromState, toState) {
  if (!Object.prototype.hasOwnProperty.call(ALLOWED_TRANSITIONS, fromState)) {
    return false;
  }

  return ALLOWED_TRANSITIONS[fromState].has(toState);
}

export function assertTransition(fromState, toState) {
  if (!canTransition(fromState, toState)) {
    throw new DomainError('INVALID_TRANSITION', `Cannot transition booking from ${fromState} to ${toState}.`);
  }

  return true;
}
