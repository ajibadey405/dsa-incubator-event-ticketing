import { performance } from 'node:perf_hooks';

const BOOKINGS = 100000;
const LOOKUPS = 500;

const bookings = Array.from({ length: BOOKINGS }, (_, index) => ({
  id: index,
  reference: `TKT-${String(index).padStart(5, '0')}`,
}));

const lookupMap = new Map(bookings.map((booking) => [booking.reference, booking]));
const targetReference = bookings[BOOKINGS - 1].reference;

const arrayStart = performance.now();
for (let i = 0; i < LOOKUPS; i += 1) {
  bookings.find((booking) => booking.reference === targetReference);
}
const arrayTime = performance.now() - arrayStart;

const mapStart = performance.now();
for (let i = 0; i < LOOKUPS; i += 1) {
  lookupMap.get(targetReference);
}
const mapTime = performance.now() - mapStart;

console.log(`Array.find over ${LOOKUPS} lookups: ${arrayTime.toFixed(3)} ms`);
console.log(`Map.get over ${LOOKUPS} lookups: ${mapTime.toFixed(3)} ms`);
