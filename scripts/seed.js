import { getDatabase } from '../src/db/connection.js';
import { hashPassword } from '../src/lib/password.js';

const db = getDatabase();
const passwordHash = await hashPassword('Dsa@2026');

const cities = [
  ['Lagos', ['The Lekki Coliseum', 'Terra Kulture Arena', 'Landmark Event Centre', 'Freedom Park']],
  ['Abuja', ['International Conference Centre', 'Harbourside Event Centre', 'Transcorp Hilton Hall', 'Maranatha Arena']],
  ['Port Harcourt', ['Aztec Arcum', 'Port Harcourt Civic Centre', 'The Hub PH']],
  ['Ibadan', ['ICC Kuto', 'International Conference Centre UI', 'Mokola Exhibition Hall']],
  ['Enugu', ['Enugu International Conference Centre', 'Nike Lake Resort Hall']],
  ['Benin City', ['Victor Uwaifo Creative Hub', 'Oba Akenzua Cultural Centre']],
  ['Kaduna', ['Arewa House Auditorium', 'Kaduna International Expo Hall']],
  ['Calabar', ['Calabar International Convention Centre', 'Tinapa Lakeside Arena']],
  ['Kano', ['Kano Trade Fair Arena', 'Ado Bayero Mall Convention Hall']],
  ['Owerri', ['Dan Anyiam Stadium Hall', 'Rockview Hotel Expo Centre']],
];

const eventNames = [
  'Afrobeats Night Live', 'Lagos Tech Summit', 'Naija Creative Expo', 'Founders & Future Forum',
  'Comedy Unfiltered', 'The Contemporary Art Fair', 'Nigerian Food Festival', 'Youth Innovation Conference',
  'African Fashion Weekend', 'Gospel Worship Experience', 'Startup Product Showcase', 'Highlife Homecoming',
  'Business Growth Masterclass', 'Film & Culture Premiere', 'Women in Leadership Forum', 'Indie Music Discovery',
  'Digital Marketing Bootcamp', 'Chess & Strategy Open', 'Fitness & Wellness Expo', 'Poetry Under the Stars',
];

const insertUser = db.prepare('INSERT OR IGNORE INTO users (id, name, email, password_hash, role) VALUES (?, ?, ?, ?, ?)');

const users = [];
for (let i = 1; i <= 40; i += 1) {
  const id = `seed-organizer-${i}`;
  users.push({ id, role: 'organizer' });
  insertUser.run(id, `Nigerian Events ${i}`, `organizer${i}@dsaevents.ng`, passwordHash, 'organizer');
}

for (let i = 1; i <= 120; i += 1) {
  const id = `seed-attendee-${i}`;
  users.push({ id, role: 'attendee' });
  insertUser.run(id, `Active Attendee ${i}`, `attendee${i}@dsaevents.ng`, passwordHash, 'attendee');
}

for (let i = 1; i <= 5; i += 1) {
  const id = `seed-staff-${i}`;
  users.push({ id, role: 'staff' });
  insertUser.run(id, `Event Staff ${i}`, `staff${i}@dsaevents.ng`, passwordHash, 'staff');
}

const insertEvent = db.prepare(`
  INSERT OR IGNORE INTO events (id, title, city, venue, starts_at, organizer_id, status)
  VALUES (?, ?, ?, ?, ?, ?, 'published')
`);
const insertTier = db.prepare(`
  INSERT OR IGNORE INTO ticket_tiers (id, event_id, name, price, capacity, sold)
  VALUES (?, ?, ?, ?, ?, ?)
`);

for (let i = 1; i <= 200; i += 1) {
  const cityIndex = (i - 1) % cities.length;
  const [city, venues] = cities[cityIndex];
  const venue = venues[(i - 1) % venues.length];
  const name = eventNames[(i - 1) % eventNames.length];
  const edition = i % 5 === 0 ? 'Special Edition' : i % 3 === 0 ? 'City Edition' : 'Live';
  const eventId = `dsa-ng-${String(i).padStart(3, '0')}`;
  const organizer = users.filter((user) => user.role === 'organizer')[(i - 1) % 40];
  const dayOffset = 14 + i * 2;
  const startsAt = new Date(Date.UTC(2026, 11, 6 + dayOffset, 15 + (i % 5), 0, 0)).toISOString();

  insertEvent.run(eventId, `${name} · ${edition}`, city, venue, startsAt, organizer.id);

  const basePrice = 3500 + ((i * 1750) % 24500);
  const tiers = [
    ['Early Bird', basePrice, 180, 55 + (i * 3) % 110],
    ['Standard', basePrice + 5000, 260, 35 + (i * 5) % 120],
    ['VIP', basePrice + 18000, 90, 10 + (i * 2) % 55],
  ];

  tiers.forEach(([tierName, price, capacity, sold], tierIndex) => {
    insertTier.run(`${eventId}-tier-${tierIndex + 1}`, eventId, tierName, price * 100, capacity, Math.min(sold, capacity));
  });
}

const insertBooking = db.prepare(`
  INSERT OR IGNORE INTO bookings (id, event_id, tier_id, user_id, quantity, amount_cents, status, reference, created_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
`);

const attendeeUsers = users.filter((user) => user.role === 'attendee');
const statuses = ['paid', 'paid', 'paid', 'pending', 'checked_in', 'cancelled'];

for (let i = 1; i <= 600; i += 1) {
  const eventNumber = ((i * 7) % 200) + 1;
  const eventId = `dsa-ng-${String(eventNumber).padStart(3, '0')}`;
  const tierIndex = (i % 3) + 1;
  const tierId = `${eventId}-tier-${tierIndex}`;
  const tier = db.prepare('SELECT price, capacity, sold FROM ticket_tiers WHERE id = ?').get(tierId);
  if (!tier) continue;

  const quantity = 1 + (i % 3);
  const status = statuses[i % statuses.length];
  const attendee = attendeeUsers[(i - 1) % attendeeUsers.length];
  const bookingId = `seed-booking-${i}`;
  const reference = `DSA-NG-${String(i).padStart(5, '0')}`;
  const createdAt = new Date(Date.UTC(2026, 11, 1 + (i % 30), 9 + (i % 8))).toISOString();

  insertBooking.run(bookingId, eventId, tierId, attendee.id, quantity, tier.price * quantity, status, reference, createdAt);
}

const syncTierSold = db.prepare('UPDATE ticket_tiers SET sold = MIN(?, capacity) WHERE id = ?');
const tiers = db.prepare('SELECT id FROM ticket_tiers').all();
for (const tier of tiers) {
  const row = db.prepare(`
    SELECT COALESCE(SUM(quantity), 0) AS quantity
    FROM bookings
    WHERE tier_id = ? AND status IN ('paid', 'pending', 'checked_in')
  `).get(tier.id);
  const existing = db.prepare('SELECT sold, capacity FROM ticket_tiers WHERE id = ?').get(tier.id);
  syncTierSold.run(Math.max(existing.sold, row.quantity), tier.id);
}

console.log('Seeded 200 Nigerian events, 165 active accounts and 600 booked-ticket records.');
console.log('Demo login: any seeded organizer/attendee/staff email; password: Dsa@2026');
