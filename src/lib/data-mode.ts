/**
 * Data-mode policy.
 *
 * When a MongoDB connection is configured (MONGODB_URI), MongoDB is the ONLY
 * source of truth: database errors are raised instead of silently falling back to the JSON files in
 * src/data/, and JSON files are never written.
 *
 * Without a database (local development / demo), the JSON files remain the data store.
 */

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.MONGODB_URI?.trim());
}

/** JSON files may only be written when no database is configured. */
export function jsonWritesAllowed(): boolean {
  return !isDatabaseConfigured();
}

/** Call at the start of a catch block around a database operation. */
export function rethrowIfDatabaseRequired(err: unknown): void {
  if (isDatabaseConfigured()) {
    throw err instanceof Error ? err : new Error(String(err));
  }
}
