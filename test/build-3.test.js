import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createApp } from '../src/http/app.js';
import { createRouter } from '../src/http/router.js';
import { assertTransition, canTransition } from '../src/domain/bookingStateMachine.js';
import { DomainError } from '../src/domain/errors.js';

const request = (server, path, options = {}) =>
  new Promise((resolve, reject) => {
    const req = server.request({
      path,
      method: options.method || 'GET',
      headers: options.headers || {},
    }, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve({
          statusCode: res.statusCode,
          headers: res.headers,
          body: text,
          json: text ? JSON.parse(text) : null,
        });
      });
    });

    req.on('error', reject);
    if (options.body) {
      req.write(options.body);
    }
    req.end();
  });

describe('Build 3 booking state machine', () => {
  it('allows legal transitions', () => {
    assert.equal(canTransition('pending', 'paid'), true);
    assert.equal(canTransition('pending', 'cancelled'), true);
    assert.equal(canTransition('paid', 'checked_in'), true);
    assert.equal(canTransition('paid', 'refunded'), true);
    assert.equal(canTransition('paid', 'cancelled'), true);
  });

  it('refuses illegal transitions', () => {
    assert.equal(canTransition('pending', 'refunded'), false);
    assert.equal(canTransition('checked_in', 'cancelled'), false);
    assert.throws(() => assertTransition('pending', 'refunded'), DomainError);
    assert.equal(assertTransition('pending', 'paid'), true);
  });

  it('marks final states as terminal', () => {
    assert.equal(canTransition('cancelled', 'paid'), false);
    assert.equal(canTransition('refunded', 'checked_in'), false);
    assert.equal(canTransition('checked_in', 'refunded'), false);
  });
});

describe('Build 3 router', () => {
  it('matches method and path params', () => {
    const router = createRouter([
      { method: 'GET', path: '/health', handler: () => ({ ok: true }) },
      { method: 'GET', path: '/events/:eventId', handler: () => ({ event: true }) },
    ]);

    const match = router.match('GET', '/events/abc-123');
    assert.deepEqual(match.params, { eventId: 'abc-123' });
    assert.equal(match.route.path, '/events/:eventId');
    assert.equal(router.match('POST', '/health'), null);
  });
});

describe('Build 3 HTTP server', () => {
  it('responds to /health and rejects unknown API routes', async () => {
    const app = createApp();
    await new Promise((resolve) => app.listen(0, resolve));
    const port = app.address().port;

    const health = await fetch(`http://127.0.0.1:${port}/health`);
    assert.equal(health.status, 200);
    assert.deepEqual(await health.json(), { status: 'ok' });

    const missing = await fetch(`http://127.0.0.1:${port}/api/unknown`);
    assert.equal(missing.status, 404);
    assert.deepEqual(await missing.json(), { error: { code: 'NOT_FOUND', message: 'Unknown API route.' } });

    app.close();
  });

  it('rejects bad JSON and prevents path escape', async () => {
    const app = createApp();
    await new Promise((resolve) => app.listen(0, resolve));
    const port = app.address().port;

    const badJson = await fetch(`http://127.0.0.1:${port}/api/test`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{bad json',
    });

    assert.equal(badJson.status, 400);
    const badBody = await badJson.json();
    assert.equal(badBody.error.code, 'BAD_REQUEST');

    const rawTraversal = await new Promise((resolve, reject) => {
      const req = app.request({
        method: 'GET',
        path: '/../package.json',
        headers: { Host: `127.0.0.1:${port}` },
      }, (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          resolve({
            statusCode: res.statusCode,
            body: text,
            json: text ? JSON.parse(text) : null,
          });
        });
      });

      req.on('error', reject);
      req.end();
    });

    assert.equal(rawTraversal.statusCode, 403);
    assert.equal(rawTraversal.json.error.code, 'FORBIDDEN');

    const encodedTraversal = await new Promise((resolve, reject) => {
      const req = app.request({
        method: 'GET',
        path: '/%2E%2E/package.json',
        headers: { Host: `127.0.0.1:${port}` },
      }, (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          resolve({
            statusCode: res.statusCode,
            body: text,
            json: text ? JSON.parse(text) : null,
          });
        });
      });

      req.on('error', reject);
      req.end();
    });

    assert.equal(encodedTraversal.statusCode, 403);
    assert.equal(encodedTraversal.json.error.code, 'FORBIDDEN');

    const stillWorks = await fetch(`http://127.0.0.1:${port}/health`);
    assert.equal(stillWorks.status, 200);
    assert.deepEqual(await stillWorks.json(), { status: 'ok' });

    app.close();
  });
});
