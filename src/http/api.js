import { createEventService } from '../services/eventService.js';
import { createBookingService } from '../services/bookingService.js';
import { createWaitlistService } from '../services/waitlistService.js';
import { DomainError } from '../domain/errors.js';
import { createMockPaymentGateway } from '../lib/mockPaymentGateway.js';
import { createClock } from '../lib/clock.js';

export function createApi(repository, paymentGateway = createMockPaymentGateway()) {
  const eventService = createEventService(repository);
  const bookingService = createBookingService(repository, paymentGateway);
  const clock = createClock();
  const waitlistService = createWaitlistService(repository, clock);

  return {
    async createEvent(req, res) {
      try {
        const body = await readJson(req);
        const event = await eventService.createEvent(body, req.user);
        res.writeHead(201, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ event }));
      } catch (error) {
        sendError(res, error);
      }
    },

    async createTier(req, res, params) {
      try {
        const body = await readJson(req);
        const tier = await eventService.addTier(params.eventId, body, req.user);
        res.writeHead(201, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ tier }));
      } catch (error) {
        sendError(res, error);
      }
    },

    async publishEvent(req, res, params) {
      try {
        const event = await eventService.publishEvent(params.eventId, req.user);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ event }));
      } catch (error) {
        sendError(res, error);
      }
    },

    async unpublishEvent(req, res, params) {
      try {
        const event = await eventService.unpublishEvent(params.eventId, req.user);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ event }));
      } catch (error) {
        sendError(res, error);
      }
    },

    async searchEvents(req, res) {
      try {
        const query = new URL(req.url, 'http://localhost').searchParams;
        const criteria = {};
        if (query.has('q')) criteria.q = query.get('q');
        if (query.has('city')) criteria.city = query.get('city');
        if (query.has('from')) criteria.from = query.get('from');
        if (query.has('to')) criteria.to = query.get('to');
        if (query.has('maxPriceCents')) criteria.maxPriceCents = Number(query.get('maxPriceCents'));
        else if (query.has('maxPrice')) criteria.maxPriceCents = Number(query.get('maxPrice'));
        if (query.has('onlyAvailable')) criteria.onlyAvailable = query.get('onlyAvailable') === 'true';
        const sortBy = query.get('sortBy') || 'date';
        const events = await eventService.listEvents(criteria, sortBy);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ events }));
      } catch (error) {
        sendError(res, error);
      }
    },

    async listBookings(req, res) {
      try {
        const userId = req.user.id;
        const bookings = await repository.listBookingsForUser(userId);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ bookings }));
      } catch (error) {
        sendError(res, error);
      }
    },

    async createBooking(req, res) {
      try {
        const body = await readJson(req);
        const booking = await bookingService.createBooking({
          eventId: body.eventId,
          tierId: body.tierId,
          userId: req.user.id,
          quantity: Number(body.quantity),
        });
        res.writeHead(201, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ booking }));
      } catch (error) {
        sendError(res, error);
      }
    },

    async payBooking(req, res, params) {
      try {
        const body = await readJson(req);
        const booking = await bookingService.payBooking(params.reference, req.user.id, body);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ booking }));
      } catch (error) {
        sendError(res, error);
      }
    },

    async cancelBooking(req, res, params) {
      try {
        const body = await readJson(req);
        const booking = await bookingService.cancelBooking(params.reference, req.user.id, body);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ booking }));
      } catch (error) {
        sendError(res, error);
      }
    },

    async getEvent(req, res, params) {
      try {
        const event = await eventService.getEventDetail(params.eventId);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ event }));
      } catch (error) {
        sendError(res, error);
      }
    },

    async joinWaitlist(req, res) {
      try {
        const body = await readJson(req);
        const waitlistEntry = await waitlistService.join({ eventId: body.eventId, tierId: body.tierId, userId: req.user.id });
        res.writeHead(201, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ waitlistEntry }));
      } catch (error) {
        sendError(res, error);
      }
    },

    async cancelWaitlist(req, res, params) {
      try {
        await waitlistService.removeFromWaitlist(params.eventId, req.user.id);
        res.writeHead(204);
        res.end();
      } catch (error) {
        sendError(res, error);
      }
    },

    async previewCancellation(req, res, params) {
      try {
        const cancellationDetails = await bookingService.previewCancellation(params.reference, req.user.id);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ cancellationDetails }));
      } catch (error) {
        sendError(res, error);
      }
    },

    async acceptWaitlistOffer(req, res, params) {
      try {
        const result = await waitlistService.acceptOffer(params.offerId, req.user.id);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(result));
      } catch (error) {
        sendError(res, error);
      }
    },

    async listWaitlistOffers(req, res) {
      try {
        const offers = typeof repository.listSeatOffersForUser === 'function'
          ? await repository.listSeatOffersForUser(req.user.id)
          : [];
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ offers }));
      } catch (error) {
        sendError(res, error);
      }
    },
  };
}

async function readJson(request) {
  if (request.body !== undefined) {
    return request.body;
  }

  const chunks = [];
  for await (const chunk of request) {
    chunks.push(Buffer.from(chunk));
  }

  if (chunks.length === 0) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw Object.assign(new Error('Invalid JSON body.'), { code: 'BAD_REQUEST', statusCode: 400 });
  }
}

function sendError(response, error) {
  const statusCode = error?.statusCode || 400;
  const code = error?.code || 'VALIDATION';
  const message = error?.message || 'Request failed.';
  response.writeHead(statusCode, { 'Content-Type': 'application/json' });
  response.end(JSON.stringify({ error: { code, message } }));
}
