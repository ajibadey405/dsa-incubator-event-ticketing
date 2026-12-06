import {
  addTier,
  bookTickets,
  cancelBooking,
  createEvent,
  createStore,
  joinWaitlist,
} from '../src/domain/inventory.js';

const store = createStore();
const event = createEvent(store, {
  name: 'Sunset Jazz Night',
  city: 'Lagos',
  venue: 'The Jazz Arena',
  date: '2026-11-15',
});

const generalAdmission = addTier(event, {
  name: 'General Admission',
  price: 5000,
  capacity: 3,
});

const adaBooking = bookTickets(store, event.id, generalAdmission.id, 'Ada', 2);
console.log(`Ada booked ${adaBooking.quantity} tickets. Reference: ${adaBooking.reference}`);

try {
  bookTickets(store, event.id, generalAdmission.id, 'Bayo', 2);
} catch (error) {
  console.log(`Bayo booking refused: ${error.code} - ${error.message}`);
}

const chineduBooking = bookTickets(store, event.id, generalAdmission.id, 'Chinedu', 1);
console.log(`Chinedu booked ${chineduBooking.quantity} tickets. Event is now sold out.`);

const waitlistOne = joinWaitlist(store, event.id, generalAdmission.id, 'Nina', 1);
const waitlistTwo = joinWaitlist(store, event.id, generalAdmission.id, 'Obi', 1);
console.log(`Waitlist: ${waitlistOne.customerName} and ${waitlistTwo.customerName}`);

const result = cancelBooking(store, event.id, adaBooking.reference);
const nextPerson = result.offered ? result.offered.customerName : 'No one';
console.log(`Booking ${adaBooking.reference} was cancelled. The next person in line is: ${nextPerson}`);
