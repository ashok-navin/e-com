import fs from "fs";
import crypto from "crypto";
import path from "path";
import { getCollection } from "./db";
import { hashPassword, verifyPassword, needsRehash } from "./password";
import { rethrowIfDatabaseRequired, jsonWritesAllowed } from "./data-mode";
import { log } from "./logger";

export interface AdminCredentials {
  email: string;
  password: string;
  updatedAt: string;
}

const CREDENTIALS_FILE = path.join(process.cwd(), "src", "data", "admin-credentials.json");

function buildDefaultCredentials(): AdminCredentials {
  const tempPassword = crypto.randomBytes(9).toString("base64url");
  console.warn(
    `[admin-auth] No admin credentials found. Created admin@buddycraftwork.com with temporary password: ${tempPassword}`
  );
  return {
    email: "admin@buddycraftwork.com",
    password: hashPassword(tempPassword),
    updatedAt: new Date().toISOString(),
  };
}

function ensureDirExists(filePath: string) {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function getCredentialsFromFile(): AdminCredentials {
  try {
    if (!fs.existsSync(CREDENTIALS_FILE)) {
      ensureDirExists(CREDENTIALS_FILE);
      const created = buildDefaultCredentials();
      fs.writeFileSync(CREDENTIALS_FILE, JSON.stringify(created, null, 2), "utf-8");
      return created;
    }
    const raw = fs.readFileSync(CREDENTIALS_FILE, "utf-8");
    const data = JSON.parse(raw);
    if (!data.email || !data.password) {
      const created = buildDefaultCredentials();
      fs.writeFileSync(CREDENTIALS_FILE, JSON.stringify(created, null, 2), "utf-8");
      return created;
    }
    return {
      email: data.email,
      password: data.password,
      updatedAt: data.updatedAt || new Date().toISOString(),
    };
  } catch (err) {
    log.error("admin-auth-store", err, { message: "admin-auth-store getCredentialsFromFile error" });
    return { email: "admin@buddycraftwork.com", password: "scrypt$invalid$invalid", updatedAt: new Date().toISOString() };
  }
}

function saveCredentialsToFile(creds: AdminCredentials): boolean {
  if (!jsonWritesAllowed()) return true;
  try {
    ensureDirExists(CREDENTIALS_FILE);
    fs.writeFileSync(CREDENTIALS_FILE, JSON.stringify(creds, null, 2), "utf-8");
    return true;
  } catch (err) {
    log.error("admin-auth-store", err, { message: "admin-auth-store saveCredentialsToFile error" });
    return false;
  }
}

export async function getAdminCredentialsFromDb(): Promise<AdminCredentials> {
  const fallback = getCredentialsFromFile();
  try {
    const col = await getCollection("admin_credentials");
    if (col) {
      const doc = await col.findOne({});
      if (doc) {
        return {
          email: String(doc.email),
          password: String(doc.password),
          updatedAt: doc.updatedAt ? String(doc.updatedAt) : new Date().toISOString(),
        };
      }
      await col.insertOne({ ...fallback, id: "singleton" });
      return fallback;
    }
  } catch (err: any) {
    rethrowIfDatabaseRequired(err);
    log.error("admin-auth-store", err.message, { message: "admin-auth-store getAdminCredentialsFromDb error" });
  }

  return fallback;
}

export async function updateAdminCredentialsInDb(
  newEmail: string,
  newPassword?: string
): Promise<{ success: boolean; email: string }> {
  const current = await getAdminCredentialsFromDb();
  const updatedEmail = newEmail.trim().toLowerCase();
  const updatedPassword = newPassword && newPassword.trim() ? hashPassword(newPassword.trim()) : current.password;
  const now = new Date().toISOString();

  const updatedCreds: AdminCredentials = {
    email: updatedEmail,
    password: updatedPassword,
    updatedAt: now,
  };

  saveCredentialsToFile(updatedCreds);

  try {
    const col = await getCollection("admin_credentials");
    if (col) {
      await col.updateOne(
        {},
        { $set: { email: updatedEmail, password: updatedPassword, updatedAt: now } },
        { upsert: true }
      );
    }
  } catch (err: any) {
    rethrowIfDatabaseRequired(err);
    log.error("admin-auth-store", err.message, { message: "admin-auth-store updateAdminCredentialsInDb error" });
  }

  return { success: true, email: updatedEmail };
}

export async function verifyAdminLoginInDb(email: string, password: string): Promise<boolean> {
  const creds = await getAdminCredentialsFromDb();
  if (!email || !password) return false;

  const inputEmail = email.trim().toLowerCase();
  const storeEmail = creds.email.trim().toLowerCase();

  const ok = inputEmail === storeEmail && verifyPassword(password, creds.password);

  if (ok && needsRehash(creds.password)) {
    try {
      await updateAdminCredentialsInDb(creds.email, password);
    } catch (err: any) {
      log.error("admin-auth-store", err.message, { message: "admin-auth-store rehash error" });
    }
  }
  return ok;
}
