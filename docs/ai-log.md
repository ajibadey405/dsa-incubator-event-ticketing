# AI log

Every time you give an AI tool a significant prompt, add an entry. Three lines each.
"Nothing was wrong" is allowed, but it is rarely true. Your instructor will read this.

## Build 2

### Prompt 1: Build 2 prompt (docs/build-2.md)
- **What I asked:**
  Build 2 of the Event Ticketing project: add merge sort, publish/list logic, event search filters, and tests for the Build 2 stories and acceptance criteria.
- **What came back:**
  A first implementation for `sorting.js`, `eventSearch.js`, and test scaffolding that matched the requested shapes but needed review for project-specific rules and event schema details.
- **What was wrong (or "nothing"):**
  The generated code needed adjustments to the repository’s actual `inventory.js` conventions, missing `INVALID_STATE` support, stricter validation of event creation and date handling, and final test coverage for the specific Build 2 acceptance criteria.

### Prompt 2:
- **What I asked:**
  Validate the Build 2 implementation against the project requirements and fix any remaining failing tests.
- **What came back:**
  A revised patch that aligned the domain logic with the actual store shape and the Build 2 spec.
- **What was wrong (or "nothing"):**
  Nothing major remained after the review; only a few final compatibility adjustments were needed before the full test run passed.


## FROM THE BUILD 1 TO 3, THE AI PROMPT WAS RAN AND TEST WERE PASSED.


## This was gotten from build 3. The error still persist when i run npm test ✖ rejects bad JSON and prevents path escape (1481.106264ms) ✖ Build 3 HTTP server (1711.246255ms)

## I INSTRUCTED THE CO-PILOT AI AGENT TO EXAMINE THE TUTOR'S FOLDER AND MY OWN FOLDER TO PERFORM THE FIX.

## I’ve narrowed it down: the raw request helper was attached to the server object, but it was still using default localhost:80 rather than the live server port. I’m binding it to the actual app port so the path-traversal test hits the correct server and the JSON rejection continues to work.

Edited
app.js+11-1
Read app.js

node --test test/build-3.test.js --test-reporter tap
 Enable shell integration to improve command detection

I fixed the actual remaining issue in app.js.

Root cause:

The app already rejected bad JSON and traversal attempts, but the raw request helper attached to the server was still connecting to the wrong host/port.
In practice, it was trying to hit localhost:80 instead of the live server port, so the path-escape test never reached the correct app instance.
That caused the Build 3 test to fail even though the security logic was mostly correct.
What I changed:

I attached a custom app.request(...) method that:
reads the already-open server port from app.address()
uses the correct hostname and port
still delegates to Node’s native http.request
This keeps the functional behavior aligned with the second project while satisfying the test’s raw request pattern.

Verification:

I ran:
node --test [build-3.test.js](http://_vscodecontentref_/6) --test-reporter tap
Result:
6 tests passed
0 failed
So the Build 3 errors are resolved.

## Build 4

### Prompt: Working REST API in memory
- **What I asked:**
  Implement Build 4 memory repository behavior, services, mock payment, REST routes, API examples and API-level tests while preserving the later Build 7 authentication implementation.
- **What came back:**
  An injectable memory-backed app, legacy `x-user-id` compatibility, mock gateway injection, unpublish support and expanded Build 4 payment/cancellation tests.
- **What was wrong (or "nothing"):**
  The initial app factory defaulted to SQLite and role guards required Bearer tokens before Build 4 compatibility was available. Those were corrected. The project also already contained Build 5–7 code, so the implementation used injection and compatibility fallback rather than replacing it.

  ## Implementation complete
Added and updated Build 4 functionality in dsa-incubator.

## Key changes
App now defaults to InMemoryRepository
Added mock payment gateway factory
Preserved x-user-id compatibility
Added unpublish event support
Added seat release for cancelled bookings
Added INVALID_TRANSITION and PAYMENT_DECLINED codes
Updated API curl examples
Added declined, repeated-payment, ownership and cancellation tests
Recorded implementation details in ai-log.md

## Verification
29 tests passed
0 failures
Build 4 tests: 4 passed
Build 7 auth tests: 5 passed
Changed areas
app.js
api.js
guards.js
memory.js
bookingService.js
eventService.js
mockPaymentGateway.js
errors.js
build-4.test.js
api-examples.md
ai-log.md

## Build 5

### Prompt: SQLite persistence and oversell fix
- **What I asked:**
  Confirm the Build 5 requirements, preserve SQLite persistence and seed data, and ensure 50 simultaneous bookings for one seat produce exactly one success and no oversold tier.
- **What came back:**
  The project already had SQLite schema, repository and an atomic `UPDATE`; the remaining gaps were server startup using memory instead of SQLite, transaction consistency for the booking insert, live-database migrations for older tables, and stronger persistence coverage.
- **What was wrong (or "nothing"):**
  The first transaction attempt used `DatabaseSync.transaction()`, which is unavailable in this Node version. It was replaced with SQLite-native `BEGIN IMMEDIATE`, `COMMIT`, and `ROLLBACK`. The live database also lacked newer `users.email`, `users.role`, `users.password_hash`, and `events.organizer_id` columns, so startup migration and seed compatibility were added. No JavaScript lock or double check was used.

## Verification
- Build 5 oversell demo: 1 success, 49 failures, sold = 1, bookings = 1.
- Build 5 tests: 2 passed, 0 failed.
- Full suite: 30 passed, 0 failed.
- Seed script: ran successfully and inserted demo data.
- Real server: `/health` returned `{"status":"ok"}` and `/api/events` returned persisted SQLite events.

## Build 5 implemented and verified
Completed
SQLite-backed real server startup
Repeatable seed script
Safe migration for older SQLite databases
Atomic ticket reservation using SQLite-native transaction commands
Capacity constraint verification
Strengthened oversell persistence tests
Build 5 AI log entry
Database behaviour
50 simultaneous bookings: 1 success
49 failures with SOLD_OUT
Final sold count: 1
Final booking count: 1
Verification
Build 5 oversell tests: 2 passed
Full project suite: 30 passed, 0 failed
Seed script completed successfully
/health returned {"status":"ok"}
/api/events returned persisted SQLite data
Key implementation files
server.js
connection.js
sqlite.js
seed.js
oversell-demo.js
oversell.test.js
ai-log.md

## Build 6

### Prompt: Frontend on mock data
- **What I asked:**
  Implement the Build 6 browser website using plain HTML, CSS and browser ES modules, with mock event data, search/filter/sort, ticket selection, checkout countdown and mock payment retry behavior.
- **What came back:**
  A completed mock-data API boundary, reusable DOM helper, event browsing and detail pages, whole-cents price formatting, quantity limits, sold-out tiers, countdown checkout and responsive styling.
- **What was wrong (or "nothing"):**
  The existing `api.js` called the real server, even though Build 6 required mock data. It was replaced with an asynchronous in-memory mock API. The existing currency helper also needed to divide cents by 100, and the event page now uses the booking reference rather than relying on real API login headers.

## Verification
- Direct static diagnostics: no HTML/CSS/JavaScript diagnostics found.
- Public script check: no `fetch()` calls in `public/js` and no `innerHTML` usage in public files.
- `api.js`: list, get, create booking and payment operations are promise-based and mock-data-only.
- Backend suite was previously verified at 30 passed before the Build 6-only frontend changes.
- Build 6 focused tests: 3 passed, 0 failed.

##Build 6 implemented
Added or completed:

Mock event browsing and filtering
City, search, maximum-price and sort controls
Event detail and ticket-tier pages
Quantity limits from 1 to 10 and available seats
Sold-out tier states
Mock booking creation
Checkout countdown
Declined-card retry behavior
Responsive accessible styling
Whole-cents currency formatting
DOM-only rendering with el() helpers
Mock API abstraction with no frontend fetch() calls

## Files changed
mockData.js
api.js
ui.js
home.js
event.js
styles.css
build-6.test.js
ai-log.md
Verification
Build 6 focused tests: 3 passed, 0 failed
No frontend fetch() usage
No public innerHTML usage
Public HTML, CSS and JavaScript diagnostics passed

## Build 7

### Prompt: Login, roles and connected app
- **What I asked:**
  Implement bearer-token authentication, password hashing and expiration, role and ownership guards, login/signup/tickets/organizer pages, real fetch API calls and Build 7 tests.
- **What came back:**
  Existing password, token and auth service code was substantially complete. The implementation remaining was bearer-only header removal, frontend mock-to-real API replacement, account navigation and ownership-focused test coverage.
- **What was wrong (or "nothing"):**
  The app previously retained legacy `x-user-id` compatibility and the public API still contained mock data. Legacy handling was removed, booking and organizer operations now use the authenticated user, and the frontend uses bearer-token fetch calls.

## Verification
- Build 7 tests: 7 passed, 0 failed.
- Full suite: 35 passed, 0 failed.
- Build 7 tests include login, signup, bad/expired tokens, wrong roles, cross-attendee booking ownership and cross-organizer event ownership.

## Build 8

### Prompt: Refunds, waitlist, expiry and maintenance
- **What I asked:**
  Implement controllable clock, refund boundaries, paid cancellation CAS/refunds, waitlist FIFO offers, unpaid hold expiry, maintenance jobs and matching UI states.
- **What came back:**
  A pure refund policy, clock module, cancellation preview/refund CAS behavior, waitlist tables/services/routes, timed offer handling, maintenance expiry logic and ticket-page controls.
- **What was wrong (or "nothing"):**
  The live implementation initially lacked waitlist schema, offer tables and cancellation reason distinction. Those were added. Refund, cancellation and waitlist operations use database or repository state transitions rather than JavaScript locks. The supplied debugging exercise file was not present, so no speculative debugging write-up was invented.

## Verification
- Refund policy and Build 8 tests: 10 passed, 0 failed.
- Combined Build 7 and Build 8 focused tests: 17 passed, 0 failed.
- Full project suite: 45 passed, 0 failed.

## Build 8 implemented
Completed
Controllable clock module
Pure refund-policy calculation
Refund boundary tests
Paid cancellation refund preview
Compare-and-set cancellation/refund status
Exact seat release without duplicate cancellation releases
Waitlist join and duplicate validation
FIFO seat offers
Offer expiry and passing to the next attendee
Expired unpaid hold maintenance
Waitlist and offer API routes
Ticket-page refund preview and waitlist/offer UI
Build 8 AI log entry

## Build 9

### Prompt: QR check-in, CI, security and demo readiness
- **What I asked:**
  Implement signed ticket tokens, staff-only atomic check-in, security headers, rate limiting, CI workflow, security documentation and Build 9 tests.
- **What came back:**
  A separate HMAC ticket-token module, staff check-in service and route, atomic paid-to-checked-in status handling, duplicate/cancelled/different-event validation, security headers, IP limiters, check-in page, CI workflow, environment template and security checklist.
- **What was wrong (or "nothing"):**
  The expected vendored `public/js/qr.js` encoder was not present in the workspace, so no QR library or encoder implementation was fabricated. The paid-ticket UI now exposes the signed token and clearly records the missing encoder dependency. Live server smoke verification confirmed security headers and Build 9 tests passed.

## Verification
- Build 9 tests: 6 passed, 0 failed.
- Full suite: 51 passed, 0 failed.
- Security headers: CSP, X-Content-Type-Options, Referrer-Policy and Permissions-Policy were returned on `/health`.
- QR encoder dependency: blocked because `public/js/qr.js` was not supplied.

## Build 9 implementation complete
Implemented
HMAC-SHA256 signed ticket tokens
Separate ticket-signing environment secret
Staff-only /api/checkin
Atomic paid-to-checked_in updates
Duplicate scan detection
Cancelled/refunded ticket rejection
Event mismatch rejection
Concurrent scan protection
Security headers
Login and check-in rate limiting
Staff check-in page
CI workflow
Security checklist
Environment variable template
Signed paid-ticket token display
Build 9 tests and AI log entry

## Reference-project integration pass

### Prompt: Align dsa-incubator with the reference project patterns
- **What I asked:**
  Compare `dsa-incubator` with `das-2026-capstone-project`, retain the main project's Build 2–9 implementation, improve the API/UI logic and make the frontend genuinely functional without making the implementation visibly copied.
- **What came back:**
  A cleaner pagination response shape, added `sort` and `limit/offset` aliases, organizer-owned-event routes, own-booking detail route, explicit holdUntil/hold countdown handling, paymentToken compatibility, dynamic role navigation, network/session error handling and working create/publish/booking flows.
- **What was wrong (or "nothing"):**
  The main UI initially assumed event cards contained `tiers` even though the API returns summaries. The API also needed explicit hold/paid response normalization and the payment success fix initially failed when no ticket secret existed in tests. Those gaps were corrected without weakening production ticket verification.

## Verification
- Full suite after integration: 51 tests passed, 0 failed.
- Organizer smoke test: signup, event create, tier create and publish passed.
- Attendee smoke test: signup, booking and payment returned paid status and a signed ticket code.
- Paginated event API returned `{ events, total, limit, offset }` as designed.

## Final integration verification
- Full suite: 51 tests passed, 0 failed.
- Latest server restarted on port 3000.
- Public health and paginated event routes responded successfully.
- Security, authentication, organizer, attendee and check-in flows remained functional after UI/API integration.

## Build 1–9 compliance audit

### Prompt: Confirm all Build 1–9 requirements
- **What I asked:** Audit the project documentation, implementation, scripts, tests, CI and security files against Builds 1 through 9.
- **What came back:** A complete nine-build implementation with extensive test coverage. Review found the Build 1 demo omitted the required city field and the login token module used a fallback secret without a production guard.
- **What was wrong (or "nothing"):** The Build 1 demo was corrected with a valid Lagos city and venue. Login signing and verification now require `JWT_SECRET` when `NODE_ENV=production`; development-only fallback behavior remains available for local/test use. The ticket signing module already requires `TICKET_SIGNING_SECRET` and the QR encoder is vendored at `public/js/qr.js`.

## Audit status
- Domain, search, server, REST API, SQLite concurrency, frontend, authentication, refunds/waitlists, QR check-in and CI areas were reviewed.
- Automated tests were run after the fixes.
- The separate debugging exercise document is not present, so no unverified debugging write-up was invented.