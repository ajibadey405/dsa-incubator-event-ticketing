# API examples

## Create event

```bash
curl -X POST http://localhost:3000/api/events \
  -H 'Content-Type: application/json' \
  -H 'x-user-id: organizer-1' \
  -d '{"title":"Lagos Tech Meetup","city":"Lagos","venue":"Lekki Hall","date":"2026-12-05T17:00:00Z"}'
```

## Create tier

```bash
curl -X POST http://localhost:3000/api/events/EVT-1/tiers \
  -H 'Content-Type: application/json' \
  -H 'x-user-id: organizer-1' \
  -d '{"name":"General","price":5000,"capacity":100}'
```

## Publish event

```bash
curl -X POST http://localhost:3000/api/events/EVT-1/publish \
  -H 'x-user-id: organizer-1'
```

## Unpublish event

```bash
curl -X POST http://localhost:3000/api/events/EVT-1/unpublish \
  -H 'x-user-id: organizer-1'
```

## Search events

```bash
curl 'http://localhost:3000/api/events?city=Lagos&sortBy=date'
```

## Book tickets

```bash
curl -X POST http://localhost:3000/api/bookings \
  -H 'Content-Type: application/json' \
  -H 'x-user-id: attendee-1' \
  -d '{"eventId":"EVT-1","tierId":"TIER-1","quantity":2}'
```

## Pay booking

```bash
curl -X POST http://localhost:3000/api/bookings/BOOK-REF/pay \
  -H 'Content-Type: application/json' \
  -H 'x-user-id: attendee-1' \
  -d '{"cardNumber":"4111111111111111","cardholderName":"Ada Lovelace"}'
```

## Test a declined card

```bash
curl -X POST http://localhost:3000/api/bookings/BOOK-REF/pay \
  -H 'Content-Type: application/json' \
  -H 'x-user-id: attendee-1' \
  -d '{"cardNumber":"FAIL4111111111111","cardholderName":"Ada Lovelace"}'
```

## Cancel an unpaid booking

```bash
curl -X POST http://localhost:3000/api/bookings/BOOK-REF/cancel \
  -H 'x-user-id: attendee-1'
```
