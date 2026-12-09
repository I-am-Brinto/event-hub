import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import type { BookingRecord, TicketType } from "@/types";
import { generateBookingReference } from "@/lib/utils";

export type LocalSeederFn = (db: DatabaseSync) => void;

interface SqliteGlobalState {
  db: DatabaseSync | null;
  dbPath: string | null;
  seeder: LocalSeederFn | null;
  seededPaths: Set<string>;
  isSeeding: boolean;
}

const globalForSqlite = globalThis as typeof globalThis & {
  __eventhubSqliteState?: SqliteGlobalState;
};

function getSqliteState(): SqliteGlobalState {
  if (!globalForSqlite.__eventhubSqliteState) {
    globalForSqlite.__eventhubSqliteState = {
      db: null,
      dbPath: null,
      seeder: null,
      seededPaths: new Set<string>(),
      isSeeding: false,
    };
  }
  return globalForSqlite.__eventhubSqliteState;
}

/**
 * Resolves the local SQLite database path.
 * Honors EVENTHUB_DB_PATH for isolated testing; otherwise defaults to .eventhub-local/eventhub.db.
 */
export function getLocalDbPath(): string {
  const configured = process.env.EVENTHUB_DB_PATH?.trim();
  if (configured) {
    return configured;
  }
  return path.join(process.cwd(), ".eventhub-local", "eventhub.db");
}

function initializeSchema(db: DatabaseSync, dbPath: string): void {
  if (dbPath !== ":memory:") {
    db.exec("PRAGMA journal_mode = WAL;");
  }
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec("PRAGMA busy_timeout = 5000;");

  db.exec(`
    CREATE TABLE IF NOT EXISTS profiles (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL DEFAULT '',
      avatar_url TEXT,
      role TEXT NOT NULL DEFAULT 'attendee' CHECK (role IN ('attendee', 'organizer', 'admin')),
      bio TEXT,
      organization_name TEXT,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS local_credentials (
      user_id TEXT PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
      password_hash TEXT NOT NULL,
      reset_token TEXT,
      reset_token_expires_at TEXT,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      slug TEXT NOT NULL UNIQUE,
      icon TEXT,
      description TEXT,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS events (
      id TEXT PRIMARY KEY,
      organizer_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT '',
      category_id TEXT NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
      cover_image TEXT,
      location TEXT NOT NULL,
      venue TEXT NOT NULL,
      start_datetime TEXT NOT NULL,
      end_datetime TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'cancelled', 'completed')),
      is_featured INTEGER NOT NULL DEFAULT 0 CHECK (is_featured IN (0, 1)),
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      CHECK (end_datetime >= start_datetime)
    );

    CREATE TABLE IF NOT EXISTS ticket_types (
      id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      description TEXT,
      price REAL NOT NULL DEFAULT 0 CHECK (price >= 0),
      total_quantity INTEGER NOT NULL CHECK (total_quantity > 0),
      available_quantity INTEGER NOT NULL CHECK (available_quantity >= 0 AND available_quantity <= total_quantity),
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS bookings (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      ticket_type_id TEXT NOT NULL REFERENCES ticket_types(id) ON DELETE RESTRICT,
      quantity INTEGER NOT NULL CHECK (quantity > 0),
      total_amount REAL NOT NULL CHECK (total_amount >= 0),
      booking_reference TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('pending', 'confirmed', 'cancelled')),
      payment_mode TEXT NOT NULL DEFAULT 'simulated' CHECK (payment_mode = 'simulated'),
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS event_reviews (
      id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
      comment TEXT,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      UNIQUE (event_id, user_id)
    );

    CREATE INDEX IF NOT EXISTS idx_profiles_role ON profiles(role);
    CREATE INDEX IF NOT EXISTS idx_events_organizer_id ON events(organizer_id);
    CREATE INDEX IF NOT EXISTS idx_events_category_id ON events(category_id);
    CREATE INDEX IF NOT EXISTS idx_events_status ON events(status);
    CREATE INDEX IF NOT EXISTS idx_events_start_datetime ON events(start_datetime);
    CREATE INDEX IF NOT EXISTS idx_ticket_types_event_id ON ticket_types(event_id);
    CREATE INDEX IF NOT EXISTS idx_bookings_user_id ON bookings(user_id);
    CREATE INDEX IF NOT EXISTS idx_bookings_event_id ON bookings(event_id);
    CREATE INDEX IF NOT EXISTS idx_bookings_ticket_type_id ON bookings(ticket_type_id);
    CREATE INDEX IF NOT EXISTS idx_bookings_status ON bookings(status);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_bookings_active_unique ON bookings(user_id, event_id, ticket_type_id) WHERE status != 'cancelled';
    CREATE INDEX IF NOT EXISTS idx_event_reviews_event_id ON event_reviews(event_id);
  `);
}

/**
 * Opens (or returns the cached) SQLite DatabaseSync connection and guarantees schema DDL exists.
 */
export function getLocalDb(): DatabaseSync {
  const state = getSqliteState();
  const targetPath = getLocalDbPath();

  if (state.db && state.dbPath === targetPath) {
    return state.db;
  }

  if (state.db) {
    try {
      state.db.close();
    } catch {
      // Ignore close error when switching paths
    }
    state.db = null;
    state.dbPath = null;
  }

  if (targetPath !== ":memory:") {
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  }

  const db = new DatabaseSync(targetPath);
  initializeSchema(db, targetPath);

  state.db = db;
  state.dbPath = targetPath;

  return db;
}

/**
 * Closes the active local SQLite connection (primarily for test cleanup).
 */
export function closeLocalDb(): void {
  const state = getSqliteState();
  if (state.db) {
    try {
      state.db.close();
    } catch {
      // Ignore already-closed handle
    }
  }
  if (state.dbPath) {
    state.seededPaths.delete(state.dbPath);
  }
  state.db = null;
  state.dbPath = null;
}

/**
 * Returns true if the local SQLite database has no profiles or categories yet.
 */
export function isDbEmpty(db: DatabaseSync = getLocalDb()): boolean {
  const profileRow = db
    .prepare("SELECT COUNT(*) AS count FROM profiles")
    .get<{ count: number }>();
  const categoryRow = db
    .prepare("SELECT COUNT(*) AS count FROM categories")
    .get<{ count: number }>();

  return Number(profileRow?.count ?? 0) === 0 && Number(categoryRow?.count ?? 0) === 0;
}

/**
 * Registers an automatic seeder invoked by ensureSeeded() when the database is empty.
 */
export function registerSeeder(seeder: LocalSeederFn): void {
  const state = getSqliteState();
  state.seeder = seeder;
}

/**
 * Invokes the registered seeder once if the database is currently empty.
 */
export function ensureSeeded(db: DatabaseSync = getLocalDb()): void {
  const state = getSqliteState();
  const currentPath = state.dbPath ?? getLocalDbPath();

  if (state.isSeeding || state.seededPaths.has(currentPath)) {
    return;
  }

  if (!isDbEmpty(db)) {
    state.seededPaths.add(currentPath);
    return;
  }

  if (!state.seeder) {
    return;
  }

  state.isSeeding = true;
  try {
    state.seeder(db);
    state.seededPaths.add(currentPath);
  } finally {
    state.isSeeding = false;
  }
}

/**
 * Executes a callback inside an IMMEDIATE SQLite transaction for atomic concurrency safety.
 */
export function runInLocalTransaction<T>(
  fn: (db: DatabaseSync) => T,
  db: DatabaseSync = getLocalDb()
): T {
  db.exec("BEGIN IMMEDIATE;");
  try {
    const result = fn(db);
    db.exec("COMMIT;");
    return result;
  } catch (error) {
    try {
      db.exec("ROLLBACK;");
    } catch {
      // Ignore rollback errors if transaction already aborted
    }
    throw error;
  }
}

export class LocalBookingError extends Error {
  statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = "LocalBookingError";
    this.statusCode = statusCode;
  }
}

function generateUniqueLocalReference(db: DatabaseSync): string {
  const checkStmt = db.prepare(
    "SELECT 1 FROM bookings WHERE booking_reference = ? LIMIT 1"
  );
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const ref = generateBookingReference();
    const existing = checkStmt.get(ref);
    if (!existing) {
      return ref;
    }
  }
  throw new LocalBookingError("Failed to generate unique booking reference", 500);
}

/**
 * Atomically creates a confirmed booking and decrements ticket availability in local SQLite.
 */
export function createBookingAtomicLocal(params: {
  userId: string;
  eventId: string;
  ticketTypeId: string;
  quantity: number;
}): BookingRecord {
  const { userId, eventId, ticketTypeId, quantity } = params;

  if (!Number.isInteger(quantity) || quantity <= 0) {
    throw new LocalBookingError("Quantity must be a positive integer", 400);
  }

  const db = getLocalDb();

  return runInLocalTransaction((tx) => {
    const userRow = tx
      .prepare("SELECT id FROM profiles WHERE id = ?")
      .get<{ id: string }>(userId);
    if (!userRow) {
      throw new LocalBookingError("User profile not found", 404);
    }

    const eventRow = tx
      .prepare("SELECT id, status FROM events WHERE id = ?")
      .get<{ id: string; status: string }>(eventId);
    if (!eventRow) {
      throw new LocalBookingError("Event not found", 404);
    }
    if (eventRow.status !== "published") {
      throw new LocalBookingError("Event is not published for booking", 409);
    }

    const ticket = tx
      .prepare(
        "SELECT id, event_id, name, description, price, total_quantity, available_quantity, created_at FROM ticket_types WHERE id = ?"
      )
      .get<TicketType>(ticketTypeId);
    if (!ticket) {
      throw new LocalBookingError("Ticket type not found", 404);
    }
    if (ticket.event_id !== eventId) {
      throw new LocalBookingError(
        "Ticket type does not belong to the specified event",
        400
      );
    }
    const duplicate = tx.prepare("SELECT id FROM bookings WHERE user_id = ? AND event_id = ? AND ticket_type_id = ? AND status != 'cancelled' LIMIT 1").get<{id:string}>(userId,eventId,ticketTypeId);
    if (duplicate) throw new LocalBookingError("You already have an active booking for this ticket",409);
    if (ticket.available_quantity < quantity) {
      throw new LocalBookingError(
        `Insufficient tickets available (requested ${quantity}, available ${ticket.available_quantity})`,
        409
      );
    }

    const updateResult = tx
      .prepare(
        "UPDATE ticket_types SET available_quantity = available_quantity - ? WHERE id = ? AND available_quantity >= ?"
      )
      .run(quantity, ticketTypeId, quantity);

    if (Number(updateResult.changes) !== 1) {
      throw new LocalBookingError("Insufficient tickets available", 409);
    }

    const bookingId = crypto.randomUUID();
    const bookingReference = generateUniqueLocalReference(tx);
    const totalAmount = Math.round(Number(ticket.price) * quantity * 100) / 100;
    const nowIso = new Date().toISOString();

    tx.prepare(
      `INSERT INTO bookings (
        id, user_id, event_id, ticket_type_id, quantity, total_amount,
        booking_reference, status, payment_mode, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'confirmed', 'simulated', ?, ?)`
    ).run(
      bookingId,
      userId,
      eventId,
      ticketTypeId,
      quantity,
      totalAmount,
      bookingReference,
      nowIso,
      nowIso
    );

    const inserted = tx
      .prepare(
        `SELECT id, user_id, event_id, ticket_type_id, quantity, total_amount,
                booking_reference, status, payment_mode, created_at, updated_at
         FROM bookings WHERE id = ?`
      )
      .get<BookingRecord>(bookingId);

    if (!inserted) {
      throw new LocalBookingError("Failed to create booking record", 500);
    }

    return inserted;
  }, db);
}

/**
 * Atomically cancels a booking and restores ticket availability in local SQLite.
 */
export function cancelBookingAtomicLocal(params: {
  bookingId: string;
  actorId: string;
}): BookingRecord {
  const { bookingId, actorId } = params;
  const db = getLocalDb();

  return runInLocalTransaction((tx) => {
    const booking = tx
      .prepare(
        `SELECT id, user_id, event_id, ticket_type_id, quantity, total_amount,
                booking_reference, status, payment_mode, created_at, updated_at
         FROM bookings WHERE id = ?`
      )
      .get<BookingRecord>(bookingId);

    if (!booking) {
      throw new LocalBookingError("Booking not found", 404);
    }

    const event = tx
      .prepare("SELECT organizer_id FROM events WHERE id = ?")
      .get<{ organizer_id: string }>(booking.event_id);

    const actor = tx
      .prepare("SELECT role FROM profiles WHERE id = ?")
      .get<{ role: string }>(actorId);

    const isAuthorized =
      actorId === booking.user_id ||
      (event && actorId === event.organizer_id) ||
      actor?.role === "admin";

    if (!isAuthorized) {
      throw new LocalBookingError("Not authorized to cancel this booking", 403);
    }

    if (booking.status === "cancelled") {
      throw new LocalBookingError("Booking is already cancelled", 409);
    }

    tx.prepare(
      `UPDATE ticket_types
       SET available_quantity = MIN(total_quantity, available_quantity + ?)
       WHERE id = ?`
    ).run(booking.quantity, booking.ticket_type_id);

    const nowIso = new Date().toISOString();
    tx.prepare(
      "UPDATE bookings SET status = 'cancelled', updated_at = ? WHERE id = ?"
    ).run(nowIso, bookingId);

    const updated = tx
      .prepare(
        `SELECT id, user_id, event_id, ticket_type_id, quantity, total_amount,
                booking_reference, status, payment_mode, created_at, updated_at
         FROM bookings WHERE id = ?`
      )
      .get<BookingRecord>(bookingId);

    if (!updated) {
      throw new LocalBookingError("Booking not found after cancellation", 500);
    }

    return updated;
  }, db);
}
