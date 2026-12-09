import type { DatabaseSync } from "node:sqlite";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import {
  cancelBookingAtomicLocal,
  closeLocalDb,
  createBookingAtomicLocal,
  ensureSeeded,
  getLocalDb,
  getLocalDbPath,
  isDbEmpty,
  LocalBookingError,
  registerSeeder,
  runInLocalTransaction,
  type LocalSeederFn,
} from "./local-sqlite";
import { seedLocalDatabase } from "@/lib/seed/demo-seed";

registerSeeder(seedLocalDatabase);

export type DbMode = "supabase" | "local-sqlite";

/**
 * Returns the active database/auth mode based on Supabase environment configuration.
 */
export function getDbMode(): DbMode {
  return isSupabaseConfigured() ? "supabase" : "local-sqlite";
}

/**
 * Returns the initialized local SQLite database and runs any registered seeder if empty.
 * Once lib/seed/demo-seed.ts is loaded/registered, seeding happens automatically on first access.
 */
export function getLocalDatabase(): DatabaseSync {
  const db = getLocalDb();
  ensureSeeded(db);
  return db;
}

export {
  cancelBookingAtomicLocal,
  closeLocalDb,
  createBookingAtomicLocal,
  ensureSeeded,
  getLocalDb,
  getLocalDbPath,
  isDbEmpty,
  LocalBookingError,
  registerSeeder,
  runInLocalTransaction,
  type LocalSeederFn,
};
