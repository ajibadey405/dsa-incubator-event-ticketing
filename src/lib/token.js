import { createHmac, timingSafeEqual } from 'node:crypto';

const DEFAULT_TOKEN_TTL_MS = 60 * 60 * 1000;
const JWT_SECRET = process.env.JWT_SECRET
  || (process.env.NODE_ENV === 'production' ? null : 'development-secret-change-me');

function getJwtSecret() {
  if (!JWT_SECRET) {
    throw Object.assign(new Error('JWT_SECRET environment variable is required.'), {
      code: 'SERVER_CONFIGURATION',
      statusCode: 500,
    });
  }
  return JWT_SECRET;
}

function encodeBase64Url(value) {
  return Buffer.from(value)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function decodeBase64Url(value) {
  return Buffer.from(String(value).replace(/-/g, '+').replace(/_/g, '/'), 'base64');
}

function signPayload(header, payload) {
  const encodedHeader = encodeBase64Url(JSON.stringify(header));
  const encodedPayload = encodeBase64Url(JSON.stringify(payload));
  const signingInput = `${encodedHeader}.${encodedPayload}`;
  const signature = createHmac('sha256', getJwtSecret()).update(signingInput).digest('base64');
  return `${signingInput}.${signature.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')}`;
}

function verifySignature(token) {
  const [headerPart, payloadPart, signaturePart] = token.split('.');
  if (!headerPart || !payloadPart || !signaturePart) return false;

  const signingInput = `${headerPart}.${payloadPart}`;
  const expectedSignature = createHmac('sha256', getJwtSecret()).update(signingInput).digest('base64');
  const normalizedExpected = expectedSignature.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  const actualSignature = Buffer.from(signaturePart, 'utf8');
  const expectedBuffer = Buffer.from(normalizedExpected, 'utf8');

  if (actualSignature.length !== expectedBuffer.length) {
    return false;
  }

  return timingSafeEqual(actualSignature, expectedBuffer);
}

export function createToken(user, ttlMs = DEFAULT_TOKEN_TTL_MS) {
  const now = Date.now();
  const payload = {
    sub: user.id,
    email: user.email,
    role: user.role,
    iat: Math.floor(now / 1000),
    exp: Math.floor((now + ttlMs) / 1000),
  };

  return signPayload({ alg: 'HS256', typ: 'JWT' }, payload);
}

export function verifyToken(token) {
  if (typeof token !== 'string' || !token.includes('.')) {
    throw Object.assign(new Error('Missing or invalid token.'), { code: 'UNAUTHENTICATED', statusCode: 401 });
  }

  const [headerPart, payloadPart, signaturePart] = token.split('.');
  if (!headerPart || !payloadPart || !signaturePart) {
    throw Object.assign(new Error('Missing or invalid token.'), { code: 'UNAUTHENTICATED', statusCode: 401 });
  }

  try {
    const header = JSON.parse(decodeBase64Url(headerPart).toString('utf8'));
    const payload = JSON.parse(decodeBase64Url(payloadPart).toString('utf8'));

    if (header.alg !== 'HS256') {
      throw Object.assign(new Error('Unsupported token algorithm.'), { code: 'UNAUTHENTICATED', statusCode: 401 });
    }

    if (!verifySignature(token)) {
      throw Object.assign(new Error('Invalid token signature.'), { code: 'UNAUTHENTICATED', statusCode: 401 });
    }

    if (payload.exp && Math.floor(Date.now() / 1000) >= Number(payload.exp)) {
      throw Object.assign(new Error('Token has expired.'), { code: 'UNAUTHENTICATED', statusCode: 401 });
    }

    return payload;
  } catch (error) {
    if (error?.code === 'UNAUTHENTICATED') throw error;
    throw Object.assign(new Error('Missing or invalid token.'), { code: 'UNAUTHENTICATED', statusCode: 401 });
  }
}
