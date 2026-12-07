import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const localTicketSecretKey = Symbol.for('dsa-incubator.ticket-signing-secret');

function getTicketSecret() {
  const secret = process.env.TICKET_SIGNING_SECRET;
  if (secret) return secret;

  if (process.env.NODE_ENV === 'production') {
    throw new Error('TICKET_SIGNING_SECRET environment variable is required in production.');
  }

  if (!globalThis[localTicketSecretKey]) {
    globalThis[localTicketSecretKey] = randomBytes(32).toString('base64url');
  }
  return globalThis[localTicketSecretKey];
}

function encode(value) {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

function decode(value) {
  return JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
}

function signPayload(payload, secret) {
  const payloadPart = encode(payload);
  const signature = createHmac('sha256', secret)
    .update(payloadPart)
    .digest('base64url');
  return `${payloadPart}.${signature}`;
}

export function signTicketToken({ bookingReference, issuedAt = Date.now() }) {
  if (!bookingReference) {
    throw new Error('Booking reference is required.');
  }
  return signPayload({ ref: bookingReference, iat: Number(issuedAt) }, getTicketSecret());
}

export function verifyTicketToken(token) {
  if (typeof token !== 'string' || token.split('.').length !== 2) {
    throw Object.assign(new Error('Invalid ticket token.'), { code: 'INVALID', statusCode: 400 });
  }

  const [payloadPart, signaturePart] = token.split('.');
  if (!payloadPart || !signaturePart) {
    throw Object.assign(new Error('Invalid ticket token.'), { code: 'INVALID', statusCode: 400 });
  }

  let payload;
  try {
    payload = decode(payloadPart);
  } catch {
    throw Object.assign(new Error('Invalid ticket token.'), { code: 'INVALID', statusCode: 400 });
  }

  const secret = getTicketSecret();
  const expected = createHmac('sha256', secret)
    .update(payloadPart)
    .digest('base64url');
  const actualBuffer = Buffer.from(signaturePart);
  const expectedBuffer = Buffer.from(expected);

  if (actualBuffer.length !== expectedBuffer.length || !timingSafeEqual(actualBuffer, expectedBuffer)) {
    throw Object.assign(new Error('Invalid ticket token.'), { code: 'INVALID', statusCode: 400 });
  }

  if (typeof payload.ref !== 'string' || !Number.isFinite(payload.iat)) {
    throw Object.assign(new Error('Invalid ticket token.'), { code: 'INVALID', statusCode: 400 });
  }

  return { bookingReference: payload.ref, issuedAt: payload.iat };
}
