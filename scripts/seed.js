import { getDatabase } from '../src/db/connection.js';

const db = getDatabase();

db.prepare(
  "INSERT OR IGNORE INTO users (id, name, email, role) VALUES (?, ?, ?, ?)"
).run('user-1', 'Demo User', 'demo@example.com', 'attendee');

const eventInsert = db.prepare(
  'INSERT OR IGNORE INTO events (id, title, city, venue, starts_at, organizer_id, status) VALUES (?, ?, ?, ?, ?, ?, ?)'
);
eventInsert.run('evt-demo', 'Demo Event', 'Lagos', 'Lekki Hall', '2026-12-05T17:00:00Z', 'user-1', 'published');

db.prepare(
  'INSERT OR IGNORE INTO ticket_tiers (id, event_id, name, price, capacity, sold) VALUES (?, ?, ?, ?, ?, ?)'
).run('tier-demo', 'evt-demo', 'General', 5000, 100, 0);

console.log('Seeded demo data.');
