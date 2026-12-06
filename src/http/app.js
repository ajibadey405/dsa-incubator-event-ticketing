import { createServer, request as httpRequest } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRouter } from './router.js';
import { InMemoryRepository } from '../repositories/memory.js';
import { createApi } from './api.js';
import { createAuthRoutes } from '../routes/auth.js';
import { requireUser, requireRole } from './guards.js';
import { verifyToken } from '../lib/token.js';
import { createMockPaymentGateway } from '../lib/mockPaymentGateway.js';
import { applySecurityHeaders } from './securityHeaders.js';
import { createRateLimiter } from '../lib/rateLimit.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const publicDir = path.resolve(__dirname, '../../public');

function sendJson(response, statusCode, payload) {
  const body = JSON.stringify(payload);
  response.statusCode = statusCode;
  response.setHeader('Content-Type', 'application/json; charset=utf-8');
  response.setHeader('Content-Length', Buffer.byteLength(body));
  response.end(body);
}

function safeJoin(baseDir, requestPath) {
  const normalized = requestPath.replace(/^[/\\]+/, '');
  return path.resolve(baseDir, normalized);
}

async function serveStaticFile(requestPath, response) {
  const safePath = safeJoin(publicDir, requestPath);
  const relative = path.relative(publicDir, safePath);

  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    sendJson(response, 403, { error: { code: 'FORBIDDEN', message: 'Access denied.' } });
    return;
  }

  try {
    await stat(safePath);
  } catch {
    sendJson(response, 404, { error: { code: 'NOT_FOUND', message: 'File not found.' } });
    return;
  }

  try {
    const content = await readFile(safePath);
    let type = 'application/octet-stream';
    if (safePath.endsWith('.html')) type = 'text/html; charset=utf-8';
    if (safePath.endsWith('.css')) type = 'text/css; charset=utf-8';
    if (safePath.endsWith('.js')) type = 'text/javascript; charset=utf-8';
    if (safePath.endsWith('.json')) type = 'application/json; charset=utf-8';
    if (safePath.endsWith('.svg')) type = 'image/svg+xml';
    if (safePath.endsWith('.png')) type = 'image/png';
    response.statusCode = 200;
    response.setHeader('Content-Type', type);
    response.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    response.setHeader('Pragma', 'no-cache');
    response.setHeader('Expires', '0');
    response.setHeader('Content-Length', content.length);
    response.end(content);
  } catch {
    sendJson(response, 500, { error: { code: 'SERVER_ERROR', message: 'Failed to read file.' } });
  }
}

async function readJsonRequestBody(request) {
  const chunks = [];

  for await (const chunk of request) {
    chunks.push(Buffer.from(chunk));
  }

  if (chunks.length === 0) {
    return {};
  }

  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw Object.assign(new Error('Invalid JSON body.'), { code: 'BAD_REQUEST', statusCode: 400 });
  }
}

function hasTraversalAttempt(rawUrl = '/') {
  const normalized = String(rawUrl || '/');
  const decoded = (() => {
    try {
      return decodeURIComponent(normalized);
    } catch {
      return normalized;
    }
  })();

  const candidates = [normalized, decoded, normalized.replace(/%2f/gi, '/').replace(/%2e/gi, '.')];

  return candidates.some((candidate) => {
    const pathPart = String(candidate || '/').split('?')[0];
    const segments = pathPart.split('/');
    return segments.includes('..') || pathPart.includes('/../') || pathPart.includes('..\\') || pathPart.includes('%2e%2e');
  });
}

async function resolveRequestUser(request, repository) {
  const authHeader = request.headers.authorization || request.headers.Authorization;
  if (typeof authHeader === 'string') {
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (match) {
      try {
        const payload = verifyToken(match[1]);
        const user = await repository.getUserById(payload.sub);
        if (user) {
          request.user = user;
          request.authMode = 'bearer';
          return;
        }
      } catch {
        request.user = null;
        request.authMode = 'invalid-bearer';
        return;
      }
    }
  }

  request.user = null;
  request.authMode = 'none';
}

export function createApp({ repository = new InMemoryRepository(), paymentGateway = createMockPaymentGateway() } = {}) {
  const api = createApi(repository, paymentGateway);
  const authRoutes = createAuthRoutes(repository);
  const router = createRouter([
    { method: 'GET', path: '/health', handler: (_req, res) => sendJson(res, 200, { status: 'ok' }) },
    { method: 'POST', path: '/auth/signup', handler: authRoutes.signup },
    { method: 'POST', path: '/auth/login', handler: authRoutes.login },
    { method: 'GET', path: '/auth/me', handler: requireUser(authRoutes.me, repository) },
    { method: 'POST', path: '/events', handler: requireRole(['organizer'], api.createEvent, repository) },
    { method: 'POST', path: '/events/:eventId/tiers', handler: requireRole(['organizer'], api.createTier, repository) },
    { method: 'POST', path: '/events/:eventId/publish', handler: requireRole(['organizer'], api.publishEvent, repository) },
    { method: 'POST', path: '/events/:eventId/unpublish', handler: requireRole(['organizer'], api.unpublishEvent, repository) },
    { method: 'GET', path: '/events', handler: api.searchEvents },
    { method: 'GET', path: '/bookings', handler: requireRole(['attendee'], api.listBookings, repository) },
    { method: 'POST', path: '/bookings', handler: requireRole(['attendee'], api.createBooking, repository) },
    { method: 'POST', path: '/bookings/:reference/pay', handler: requireRole(['attendee'], api.payBooking, repository) },
    { method: 'POST', path: '/bookings/:reference/cancel', handler: requireRole(['attendee'], api.cancelBooking, repository) },
    { method: 'GET', path: '/events/:eventId', handler: api.getEvent },
    { method: 'POST', path: '/waitlist', handler: requireRole(['attendee'], api.joinWaitlist, repository) },
    { method: 'DELETE', path: '/waitlist/:eventId', handler: requireRole(['attendee'], api.cancelWaitlist, repository) },
    { method: 'POST', path: '/waitlist/offers/:offerId/accept', handler: requireRole(['attendee'], api.acceptWaitlistOffer, repository) },
    { method: 'GET', path: '/bookings/:reference/cancellation-preview', handler: requireRole(['attendee'], api.previewCancellation, repository) },
    { method: 'GET', path: '/waitlist/offers', handler: requireRole(['attendee'], api.listWaitlistOffers, repository) },
    { method: 'POST', path: '/checkin', handler: requireRole(['staff'], api.checkin, repository) },
    { method: 'GET', path: '/my/events', handler: requireRole(['organizer'], api.listOwnedEvents, repository) },
    { method: 'GET', path: '/bookings/:reference', handler: requireRole(['attendee'], api.getBooking, repository) },
    { method: 'PUT', path: '/events/:eventId', handler: requireRole(['organizer'], api.updateEvent, repository) },
    { method: 'PUT', path: '/events/:eventId/tiers/:tierId', handler: requireRole(['organizer'], api.updateTier, repository) },
    { method: 'GET', path: '/my/attendees', handler: requireRole(['organizer'], api.listAttendeeRegistrations, repository) },
  ]);

  const loginLimiter = createRateLimiter({ limit: 10, windowMs: 60 * 1000 });
  const checkinLimiter = createRateLimiter({ limit: 20, windowMs: 60 * 1000 });

  const app = createServer(async (request, response) => {
    try {
      const rawUrl = request.url || '/';
      const url = new URL(rawUrl, 'http://localhost');
      const method = request.method || 'GET';
      const pathname = url.pathname;
      const contentType = String(request.headers['content-type'] || '');

      applySecurityHeaders(response);

      if (hasTraversalAttempt(rawUrl)) {
        sendJson(response, 403, { error: { code: 'FORBIDDEN', message: 'Access denied.' } });
        return;
      }

      await resolveRequestUser(request, repository);

      const clientIp = request.socket?.remoteAddress || 'unknown';

      if (pathname === '/api/auth/login' && method === 'POST' && !loginLimiter.isAllowed(clientIp)) {
        sendJson(response, 429, { error: { code: 'RATE_LIMITED', message: 'Too many login attempts.' } });
        return;
      }

      if (pathname === '/api/checkin' && method === 'POST' && !checkinLimiter.isAllowed(clientIp)) {
        sendJson(response, 429, { error: { code: 'RATE_LIMITED', message: 'Too many check-in attempts.' } });
        return;
      }

      if (method !== 'GET' && (contentType.includes('application/json') || request.headers['content-length'] !== undefined)) {
        try {
          request.body = await readJsonRequestBody(request);
        } catch (error) {
          sendJson(response, error.statusCode || 400, {
            error: { code: error.code || 'BAD_REQUEST', message: error.message || 'Invalid JSON body.' },
          });
          return;
        }
      }

      if (pathname === '/health') {
        const match = router.match(method, '/health');
        if (match) {
          await match.route.handler(request, response, match.params);
          return;
        }
      }

      if (pathname.startsWith('/api')) {
        const normalizedPath = pathname.replace(/^\/api/, '') || '/';
        const match = router.match(method, normalizedPath);

        if (!match) {
          sendJson(response, 404, { error: { code: 'NOT_FOUND', message: 'Unknown API route.' } });
          return;
        }

        await match.route.handler(request, response, match.params);
        return;
      }

      const routeMatch = router.match(method, pathname);
      if (routeMatch) {
        await routeMatch.route.handler(request, response, routeMatch.params);
        return;
      }

      if (pathname === '/' || pathname === '/index.html') {
        await serveStaticFile('index.html', response);
        return;
      }

      if (pathname.startsWith('/')) {
        await serveStaticFile(pathname.slice(1), response);
        return;
      }

      sendJson(response, 404, { error: { code: 'NOT_FOUND', message: 'Not found.' } });
    } catch (error) {
      sendJson(response, error?.statusCode || 500, {
        error: { code: error?.code || 'SERVER_ERROR', message: error?.message || 'Unexpected server error.' },
      });
    }
  });

  app.request = (options, callback) => {
    const address = app.address();
    const port = options?.port ?? (address && typeof address.port === 'number' ? address.port : 80);
    const hostname = options?.hostname ?? options?.host ?? '127.0.0.1';

    return httpRequest({
      ...options,
      hostname,
      port,
    }, callback);
  };

  return app;
}

export async function startServer(port = 3000) {
  const app = createApp();
  return new Promise((resolve) => {
    app.listen(port, () => resolve(app));
  });
}
