import { randomBytes, randomUUID } from 'node:crypto';

const REFERENCE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function newId() {
  return randomUUID();
}

export function newReference() {
  const bytes = randomBytes(6);
  let reference = '';

  for (const value of bytes) {
    reference += REFERENCE_ALPHABET[value % REFERENCE_ALPHABET.length];
  }

  return reference;
}
