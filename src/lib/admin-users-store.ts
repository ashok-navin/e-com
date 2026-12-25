import crypto from "crypto";
import { getCollection } from "./db";
import { hashPassword, needsRehash, verifyPassword } from "./password";
import { AdminRole, normalizeRole } from "./permissions";
import { getAdminCredentialsFromDb, updateAdminCredentialsInDb, verifyAdminLoginInDb } from "./admin-auth-store";

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: AdminRole;
  status: "Active" | "Disabled";
  lastLoginAt?: string;
  createdAt?: string;
}

function mapDoc(r: any): AdminUser {
  return {
    id: String(r.id),
    name: r.name || "Admin",
    email: String(r.email).toLowerCase(),
    role: normalizeRole(r.role),
    status: r.status === "Disabled" ? "Disabled" : "Active",
    lastLoginAt: r.lastLoginAt ? new Date(r.lastLoginAt).toISOString() : undefined,
    createdAt: r.createdAt ? new Date(r.createdAt).toISOString() : undefined,
  };
}

async function ensureOwner(): Promise<void> {
  const col = await getCollection("admin_users");
  if (!col) return;
  const existing = await col.findOne({ role: "owner", status: "Active" });
  if (existing) return;
  const legacy = await getAdminCredentialsFromDb();
  const now = new Date().toISOString();
  await col.updateOne(
    { email: legacy.email.toLowerCase() },
    {
      $set: { role: "owner", status: "Active", password: legacy.password, updatedAt: now },
      $setOnInsert: { id: "owner", name: "Owner", email: legacy.email.toLowerCase(), createdAt: now },
    },
    { upsert: true }
  );
}

export async function verifyAdminLogin(email: string, password: string): Promise<AdminUser | null> {
  const cleanEmail = String(email || "").trim().toLowerCase();
  if (!cleanEmail || !password) return null;

  const col = await getCollection("admin_users");
  if (!col) {
    const ok = await verifyAdminLoginInDb(cleanEmail, password);
    if (!ok) return null;
    const creds = await getAdminCredentialsFromDb();
    return { id: "owner", name: "Owner", email: creds.email.toLowerCase(), role: "owner", status: "Active" };
  }

  await ensureOwner();
  const row = await col.findOne({ email: cleanEmail });
  if (!row || row.status === "Disabled") return null;
  if (!verifyPassword(password, String(row.password))) return null;

  const now = new Date().toISOString();
  const setFields: Record<string, any> = { lastLoginAt: now };
  if (needsRehash(String(row.password))) {
    setFields.password = hashPassword(password);
  }
  await col.updateOne({ id: row.id }, { $set: setFields });
  return mapDoc({ ...row, lastLoginAt: now });
}

export async function getAdminUserByEmail(email: string): Promise<AdminUser | null> {
  const col = await getCollection("admin_users");
  const clean = String(email || "").trim().toLowerCase();
  if (!col) {
    const creds = await getAdminCredentialsFromDb();
    return creds.email.toLowerCase() === clean
      ? { id: "owner", name: "Owner", email: clean, role: "owner", status: "Active" }
      : null;
  }
  const row = await col.findOne({ email: clean });
  return row ? mapDoc(row) : null;
}

export async function listAdminUsers(): Promise<AdminUser[]> {
  const col = await getCollection("admin_users");
  if (!col) {
    const creds = await getAdminCredentialsFromDb();
    return [{ id: "owner", name: "Owner", email: creds.email.toLowerCase(), role: "owner", status: "Active" }];
  }
  await ensureOwner();
  const rows = await col.find({}).sort({ createdAt: 1, id: 1 }).toArray();
  return rows.map(mapDoc);
}

async function requireCol() {
  const col = await getCollection("admin_users");
  if (!col) throw new Error("Managing multiple admin users needs the database (set MONGODB_URI).");
  return col;
}

export async function createAdminUser(input: { name: string; email: string; role: AdminRole; password: string }): Promise<AdminUser> {
  const col = await requireCol();
  const email = input.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Please enter a valid email address.");
  if (!input.password || input.password.length < 10) throw new Error("The initial password must be at least 10 characters.");
  const exists = await col.findOne({ email });
  if (exists) throw new Error("An admin with this email already exists.");
  const now = new Date().toISOString();
  const doc = {
    id: `adm-${crypto.randomBytes(6).toString("hex")}`,
    name: input.name.trim() || "Admin",
    email,
    password: hashPassword(input.password),
    role: normalizeRole(input.role),
    status: "Active",
    createdAt: now,
    updatedAt: now,
  };
  await col.insertOne(doc);
  return mapDoc(doc);
}

export async function updateAdminUser(
  id: string,
  updates: { name?: string; role?: AdminRole; status?: "Active" | "Disabled" }
): Promise<AdminUser> {
  const col = await requireCol();
  const current = await col.findOne({ id });
  if (!current) throw new Error("Admin user not found.");
  const before = mapDoc(current);

  const losingOwner =
    before.role === "owner" &&
    before.status === "Active" &&
    ((updates.role && normalizeRole(updates.role) !== "owner") || updates.status === "Disabled");
  if (losingOwner) {
    const owners = await col.countDocuments({ role: "owner", status: "Active" });
    if (owners <= 1) throw new Error("There must always be at least one active Owner.");
  }

  const setFields: Record<string, any> = { updatedAt: new Date().toISOString() };
  if (updates.name?.trim()) setFields.name = updates.name.trim();
  if (updates.role) setFields.role = normalizeRole(updates.role);
  if (updates.status) setFields.status = updates.status;

  const updated = await col.findOneAndUpdate({ id }, { $set: setFields }, { returnDocument: "after" });
  return mapDoc(updated);
}

export async function updateOwnCredentials(
  currentEmail: string,
  currentPassword: string,
  changes: { email?: string; newPassword?: string }
): Promise<AdminUser> {
  const me = await verifyAdminLogin(currentEmail, currentPassword);
  if (!me) throw new Error("Your current password is incorrect.");
  const newEmail = changes.email?.trim().toLowerCase();
  if (newEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail)) throw new Error("Please enter a valid email address.");
  if (changes.newPassword && changes.newPassword.length < 10) throw new Error("The new password must be at least 10 characters.");

  const col = await getCollection("admin_users");
  if (!col) {
    const result = await updateAdminCredentialsInDb(newEmail || me.email, changes.newPassword);
    return { ...me, email: result.email.toLowerCase() };
  }
  if (newEmail && newEmail !== me.email) {
    const taken = await col.findOne({ email: newEmail });
    if (taken) throw new Error("Another admin already uses this email.");
  }
  const setFields: Record<string, any> = { updatedAt: new Date().toISOString() };
  if (newEmail) setFields.email = newEmail;
  if (changes.newPassword) setFields.password = hashPassword(changes.newPassword);

  const updated = await col.findOneAndUpdate({ id: me.id }, { $set: setFields }, { returnDocument: "after" });
  return mapDoc(updated);
}

export async function resetAdminPassword(id: string, newPassword: string): Promise<void> {
  const col = await requireCol();
  if (!newPassword || newPassword.length < 10) throw new Error("The password must be at least 10 characters.");
  const res = await col.updateOne(
    { id },
    { $set: { password: hashPassword(newPassword), updatedAt: new Date().toISOString() } }
  );
  if (res.matchedCount === 0) throw new Error("Admin user not found.");
}
