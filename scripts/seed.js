import { getDatabase } from '../src/db/connection.js';

const db = getDatabase();

const now = new Date().toISOString();

db.prepare('DELETE FROM bookings').run();
db.prepare('DELETE FROM ticket_tiers').run();
db.prepare('DELETE FROM events').run();
db.prepare('DELETE FROM users').run();

db.prepare(
  'INSERT INTO users (id, name, created_at) VALUES (?, ?, ?)'
).run('user-1', 'Demo User', now);

db.prepare(
  'INSERT INTO events (id, title, city, venue, starts_at, status) VALUES (?, ?, ?, ?, ?, ?)'
).run('evt-demo', 'Demo Event', 'Lagos', 'Lekki Hall', '2026-12-05T17:00:00Z', 'published');

db.prepare(
  'INSERT INTO ticket_tiers (id, event_id, name, price, capacity, sold) VALUES (?, ?, ?, ?, ?, ?)'
).run('tier-demo', 'evt-demo', 'General', 5000, 100, 0);

console.log('Seeded demo data.');
