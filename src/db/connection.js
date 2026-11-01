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

  globalThis[globalKey] = database;
}

export function getDatabase() {
  return globalThis[globalKey];
}
