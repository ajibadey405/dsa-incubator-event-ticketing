# API examples

## Sign up

```bash
curl -X POST http://localhost:3000/api/auth/signup \
  -H 'Content-Type: application/json' \
  -d '{"name":"Organizer One","email":"organizer@example.com","password":"secret123","role":"organizer"}'
```

## Log in

```bash
curl -X POST http://localhost:3000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"organizer@example.com","password":"secret123"}'
```

Save the returned token as `TOKEN`:

```bash
export TOKEN="YOUR_BEARER_TOKEN"
```

## Create event

```bash
curl -X POST http://localhost:3000/api/events \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"title":"Lagos Tech Meetup","city":"Lagos","venue":"Lekki Hall","date":"2026-12-05T17:00:00Z"}'
```

## Create tier

```bash
curl -X POST http://localhost:3000/api/events/EVT-1/tiers \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"name":"General","price":5000,"capacity":100}'
```

## Publish event

```bash
curl -X POST http://localhost:3000/api/events/EVT-1/publish \
  -H "Authorization: Bearer $TOKEN"
```

## Search events

```bash
curl 'http://localhost:3000/api/events?city=Lagos&sortBy=date'
```

## Sign up as attendee

```bash
curl -X POST http://localhost:3000/api/auth/signup \
  -H 'Content-Type: application/json' \
  -d '{"name":"Attendee One","email":"attendee@example.com","password":"secret123","role":"attendee"}'
```

Log in and save the attendee token as `ATTENDEE_TOKEN`.

## Book tickets

```bash
curl -X POST http://localhost:3000/api/bookings \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $ATTENDEE_TOKEN" \
  -d '{"eventId":"EVT-1","tierId":"TIER-1","quantity":2}'
```

## Pay booking

```bash
curl -X POST http://localhost:3000/api/bookings/BOOK-REF/pay \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $ATTENDEE_TOKEN" \
  -d '{"cardNumber":"4111111111111111","cardholderName":"Ada Lovelace"}'
```

## Cancel unpaid booking

```bash
curl -X POST http://localhost:3000/api/bookings/BOOK-REF/cancel \
  -H "Authorization: Bearer $ATTENDEE_TOKEN"
```

## Preview cancellation refund

```bash
curl -H "Authorization: Bearer $ATTENDEE_TOKEN" \
  http://localhost:3000/api/bookings/BOOK-REF/cancellation-preview
```

## Join waitlist

```bash
curl -X POST http://localhost:3000/api/waitlist \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $ATTENDEE_TOKEN" \
  -d '{"eventId":"EVT-1","tierId":"TIER-1"}'
```

## List waitlist offers

```bash
curl -H "Authorization: Bearer $ATTENDEE_TOKEN" \
  http://localhost:3000/api/waitlist/offers
```

## Accept waitlist offer

```bash
curl -X POST http://localhost:3000/api/waitlist/offers/OFFER-1/accept \
  -H "Authorization: Bearer $ATTENDEE_TOKEN"
```
