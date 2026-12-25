import { MongoClient, Db, Collection, Document } from "mongodb";
import { log } from "./logger";

declare global {
  // eslint-disable-next-line no-var
  var __mongoClientPromise: Promise<MongoClient> | undefined;
}

let clientPromise: Promise<MongoClient> | null = null;

function resolveMongoUri(): string | null {
  const uri = process.env.MONGODB_URI?.trim();
  return uri || null;
}

function resolveDbName(uri: string): string {
  const explicit = process.env.MONGODB_DB?.trim();
  if (explicit) return explicit;
  try {
    const url = new URL(uri.replace(/^mongodb\+srv:/, "https:").replace(/^mongodb:/, "http:"));
    const pathName = url.pathname.replace(/^\//, "").trim();
    if (pathName) return pathName;
  } catch {
    // ignore URL parse failures for multi-host connection strings
  }
  return "buddy_craftwork";
}

export async function getMongoClient(): Promise<MongoClient | null> {
  const uri = resolveMongoUri();
  if (!uri) return null;

  if (process.env.NODE_ENV !== "production" && globalThis.__mongoClientPromise) {
    return globalThis.__mongoClientPromise;
  }
  if (clientPromise) return clientPromise;

  try {
    const client = new MongoClient(uri, {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 5000,
    });
    const promise = client.connect().catch((err) => {
      clientPromise = null;
      if (process.env.NODE_ENV !== "production") {
        globalThis.__mongoClientPromise = undefined;
      }
      log.error("db", err, { message: "Failed to connect to MongoDB" });
      throw err;
    });

    clientPromise = promise;
    if (process.env.NODE_ENV !== "production") {
      globalThis.__mongoClientPromise = promise;
    }
    return promise;
  } catch (err) {
    log.error("db", err, { message: "Failed to initialize MongoDB client" });
    return null;
  }
}

export async function getMongoDb(): Promise<Db | null> {
  const uri = resolveMongoUri();
  if (!uri) return null;
  const client = await getMongoClient();
  if (!client) return null;
  return client.db(resolveDbName(uri));
}

export async function getCollection<T extends Document = Document>(
  name: string
): Promise<Collection<T> | null> {
  const db = await getMongoDb();
  if (!db) return null;
  return db.collection<T>(name);
}

/**
 * Legacy compatibility helper — returns null when MongoDB is used so callers
 * migrate to getMongoDb() / getCollection().
 */
export function getDbPool(): null {
  return null;
}

export async function queryDb<T = any>(_text: string, _params?: any[]): Promise<T[]> {
  return [];
}
