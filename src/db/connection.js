import { DatabaseSync } from 'node:sqlite';
import { readFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const defaultDbDir = path.resolve(__dirname, '../../data');
const dbPath = process.env.DB_PATH || path.join(defaultDbDir, 'event-ticketing.db');

const globalKey = Symbol.for('dsa-incubator.sqlite.database');

if (!globalThis[globalKey]) {
  mkdirSync(defaultDbDir, { recursive: true });

  const database = new DatabaseSync(dbPath);
  database.exec('PRAGMA foreign_keys = ON;');
  database.exec('PRAGMA busy_timeout = 5000;');
  database.exec('PRAGMA journal_mode = WAL;');

  const schemaSql = readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  database.exec(schemaSql);

  const userColumns = database.prepare('PRAGMA table_info(users)').all().map((column) => column.name);

  if (!userColumns.includes('email')) {
    database.exec('ALTER TABLE users ADD COLUMN email TEXT');
  }
  if (!userColumns.includes('password_hash')) {
    database.exec('ALTER TABLE users ADD COLUMN password_hash TEXT');
  }
  if (!userColumns.includes('role')) {
    database.exec("ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'attendee'");
  }

  database.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email ON users(email) WHERE email IS NOT NULL');

  const eventColumns = database.prepare('PRAGMA table_info(events)').all().map((column) => column.name);
  if (!eventColumns.includes('organizer_id')) {
    database.exec('ALTER TABLE events ADD COLUMN organizer_id TEXT');
  }

  const bookingColumns = database.prepare('PRAGMA table_info(bookings)').all().map((column) => column.name);
  if (!bookingColumns.includes('cancellation_reason')) {
    database.exec('ALTER TABLE bookings ADD COLUMN cancellation_reason TEXT');
  }
  if (!bookingColumns.includes('checked_in_at')) {
    database.exec('ALTER TABLE bookings ADD COLUMN checked_in_at TEXT');
  }

  globalThis[globalKey] = database;
}

export function getDatabase() {
  return globalThis[globalKey];
}
