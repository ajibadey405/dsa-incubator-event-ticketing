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