# Architecture and booking lifecycle

## Layer diagram

```mermaid
flowchart TD
  A[Routes / HTTP handlers] --> B[Services]
  B --> C[Domain rules]
  B --> D[Repositories / storage]
  C --> E[State and validation logic]

  A -. may read request data and call services .-> B
  B -. may validate and coordinate domain operations .-> C
  D -. may persist and fetch records .-> B
```

- Routes may parse HTTP requests, validate incoming shape, and delegate work to services. They may not contain business rules or talk directly to the database.
- Services may coordinate the workflow, call domain rules, and use repositories for persistence. They may not handle HTTP concerns or directly answer the client.
- Domain rules may enforce business logic, invariants, and state transitions. They may not depend on HTTP request objects or storage internals.
- Repositories may read and write stored data and return domain objects. They may not contain application-specific policy or route logic.

## Data model

```mermaid
classDiagram
  class Event {
    +id
    +title
    +city
    +venue
    +startsAt
    +status
  }

  class TicketTier {
    +id
    +eventId
    +name
    +priceCents
    +capacity
    +sold
  }

  class Booking {
    +id
    +eventId
    +tierId
    +userId
    +quantity
    +amountCents
    +status
  }

  class User {
    +id
    +name
    +role
  }

  Event "1" --> "many" TicketTier
  Event "1" --> "many" Booking
  User "1" --> "many" Booking
  TicketTier "1" --> "many" Booking
```

## Booking lifecycle

```mermaid
stateDiagram-v2
  [*] --> pending
  pending --> paid: pay
  pending --> cancelled: cancel
  paid --> checked_in: check in
  paid --> refunded: refund
  paid --> cancelled: cancel
  cancelled --> [*]
  refunded --> [*]
  checked_in --> [*]
```

- `pending`: a booking is created and holds seats.
- `paid`: payment is acknowledged and the booking is confirmed.
- `cancelled`: the booking ended without admission.
- `refunded`: funds are returned after a paid booking is refunded.
- `checked_in`: the attendee has been admitted at the door.
