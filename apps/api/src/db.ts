import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";

function defaultDatabasePath() {
  if (process.env.DATABASE_PATH) return process.env.DATABASE_PATH;
  if (process.env.VERCEL) return "/tmp/encuentra-parking.sqlite";
  return resolve(dirname(fileURLToPath(import.meta.url)), "../data/encuentra-parking.sqlite");
}

export function openDatabase(databasePath = defaultDatabasePath()) {
  const absolute = resolve(databasePath);
  mkdirSync(dirname(absolute), { recursive: true });
  const db = new DatabaseSync(absolute);
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec("PRAGMA journal_mode = WAL;");
  migrate(db);
  return db;
}

export function migrate(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      device_id TEXT NOT NULL UNIQUE,
      role TEXT,
      label TEXT,
      people_helped INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS cities (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      center_lat REAL NOT NULL,
      center_lng REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS zones (
      id TEXT PRIMARY KEY,
      city_id TEXT NOT NULL REFERENCES cities(id),
      name TEXT NOT NULL,
      geometry TEXT NOT NULL,
      centroid_lat REAL NOT NULL,
      centroid_lng REAL NOT NULL,
      free_days TEXT NOT NULL,
      free_hours TEXT NOT NULL,
      has_time_limit INTEGER NOT NULL,
      restrictions TEXT NOT NULL,
      zbe_affected INTEGER NOT NULL DEFAULT 0,
      zbe_note TEXT,
      zbe_reliable INTEGER NOT NULL DEFAULT 0,
      compatible_labels TEXT,
      last_confirmed_at TEXT NOT NULL,
      confirmation_count INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL,
      author_id TEXT NOT NULL REFERENCES users(id),
      photo_url TEXT,
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS comments (
      id TEXT PRIMARY KEY,
      zone_id TEXT NOT NULL REFERENCES zones(id) ON DELETE CASCADE,
      author_label TEXT NOT NULL,
      text TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS confirmations (
      id TEXT PRIMARY KEY,
      zone_id TEXT NOT NULL REFERENCES zones(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id),
      result TEXT NOT NULL,
      reason TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reports (
      id TEXT PRIMARY KEY,
      zone_id TEXT NOT NULL REFERENCES zones(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id),
      text TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS help_requests (
      id TEXT PRIMARY KEY,
      city_id TEXT NOT NULL REFERENCES cities(id),
      user_id TEXT NOT NULL REFERENCES users(id),
      lat REAL,
      lng REAL,
      created_at TEXT NOT NULL
    );
  `);
}

export type AppDatabase = DatabaseSync;

export function asRow<T>(value: unknown): T {
  return value as T;
}

export function asRows<T>(value: unknown): T[] {
  return value as T[];
}
