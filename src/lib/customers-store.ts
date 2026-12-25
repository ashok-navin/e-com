import fs from "fs";
import path from "path";
import { Customer } from "@/types";
import { getAllOrders } from "@/lib/orders-store";
import { getCollection } from "./db";
import { hashPassword, verifyPassword, needsRehash } from "./password";
import { rethrowIfDatabaseRequired, jsonWritesAllowed } from "./data-mode";
import { log } from "./logger";
import { composeAddress, shippingFromColumns, type ShippingAddress } from "./indian-address";

const DATA_FILE = path.join(process.cwd(), "src", "data", "custom-customers.json");

export function mapDbRowToCustomer(c: any): Customer {
  return {
    id: String(c.id),
    name: c.name || "Customer",
    email: c.email || "",
    phone: c.phone || "",
    password: c.password || "",
    address: c.address || "",
    addressParts: shippingFromColumns({
      line1: c.address_line1,
      landmark: c.address_landmark,
      city: c.address_city,
      state: c.address_state,
      pincode: c.address_pincode,
    }),
    orders: Number(c.orders_count) || 0,
    spent: Number(c.total_spent) || 0,
    status: (c.status as any) || "Active",
    joined: c.joined_date || "",
    createdAt: new Date(c.created_at || Date.now()).getTime(),
  };
}

export async function getCustomersFromDb(): Promise<Customer[]> {
  const col = await getCollection("customers");
  if (col) {
    try {
      const rows = await col.find({}).sort({ created_at: -1, createdAt: -1 }).toArray();
      return rows.map(mapDbRowToCustomer);
    } catch (err: any) {
      rethrowIfDatabaseRequired(err);
      log.error("customers-store", err.message, { message: "Error fetching customers from DB" });
    }
  }
  return getAllCustomers();
}

export async function getCustomerByIdFromDb(id: string): Promise<Customer | null> {
  const col = await getCollection("customers");
  if (col) {
    try {
      const doc = await col.findOne({ id });
      if (doc) return mapDbRowToCustomer(doc);
      return null;
    } catch (err: any) {
      rethrowIfDatabaseRequired(err);
      log.error("customers-store", err.message, { message: "Error fetching customer by ID from DB" });
    }
  }
  return getCustomerById(id) || null;
}

export async function getCustomerByIdentifierFromDb(identifier: string): Promise<Customer | null> {
  const clean = identifier.trim().toLowerCase();
  const digits = identifier.replace(/\D/g, "");
  const last10 = digits.length >= 10 ? digits.slice(-10) : "";
  const col = await getCollection("customers");

  if (col) {
    try {
      const all = await col.find({}).toArray();
      const match = all.find((c) => {
        const em = String(c.email || "").trim().toLowerCase();
        const ph = String(c.phone || "").trim();
        const phDigits = ph.replace(/\D/g, "");
        return em === clean || ph === identifier.trim() || (last10 && phDigits.endsWith(last10));
      });
      if (match) return mapDbRowToCustomer(match);

      const ordCol = await getCollection("orders");
      if (ordCol) {
        const ords = await ordCol.find({}).sort({ createdAt: -1 }).toArray();
        const ordMatch = ords.find((o) => {
          const em = String(o.customer?.email || "").trim().toLowerCase();
          const ph = String(o.customer?.phone || "").trim();
          const phDigits = ph.replace(/\D/g, "");
          return em === clean || ph === identifier.trim() || (last10 && phDigits.endsWith(last10));
        });
        if (ordMatch) {
          return {
            id: `ord-cust-${Date.now()}`,
            name: ordMatch.customer?.fullName || "Customer",
            email: ordMatch.customer?.email || clean,
            phone: ordMatch.customer?.phone || identifier.trim(),
            password: "",
            address: ordMatch.customer?.address || "",
            orders: 1,
            spent: 0,
            status: "Active",
            joined: new Date(ordMatch.createdAt || Date.now()).toISOString().split("T")[0],
            createdAt: Number(ordMatch.createdAt || Date.now()),
          };
        }
      }
    } catch (err: any) {
      rethrowIfDatabaseRequired(err);
      log.error("customers-store", err.message, { message: "Error fetching customer by identifier from DB" });
    }
  }
  return getCustomerByIdentifier(identifier) || null;
}

export async function addCustomerToDb(data: {
  name: string;
  email: string;
  phone?: string;
  password?: string;
  address?: string;
}): Promise<{ success: boolean; customer?: Customer; error?: string }> {
  const col = await getCollection("customers");
  const emailClean = data.email.trim().toLowerCase();
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(emailClean)) {
    return {
      success: false,
      error: "Please enter a valid email address (e.g. name@example.com).",
    };
  }

  const existing = await getCustomerByIdentifierFromDb(emailClean);
  if (existing) {
    return {
      success: false,
      error: "An account with this email already exists. Please log in.",
    };
  }

  if (data.phone) {
    const existingPhone = await getCustomerByIdentifierFromDb(data.phone);
    if (existingPhone) {
      return {
        success: false,
        error: "An account with this phone number already exists. Please log in.",
      };
    }
  }

  const now = new Date();
  const joinedDate = now.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  const id = `cust-${Date.now()}`;

  if (col) {
    try {
      const doc = {
        id,
        name: data.name.trim(),
        email: emailClean,
        phone: data.phone?.trim() || null,
        password: data.password?.trim() ? hashPassword(data.password.trim()) : "",
        address: data.address?.trim() || null,
        orders_count: 0,
        total_spent: 0,
        status: "New",
        joined_date: joinedDate,
        created_at: now.toISOString(),
        createdAt: now.getTime(),
      };
      await col.insertOne(doc);
      return { success: true, customer: mapDbRowToCustomer(doc) };
    } catch (err: any) {
      rethrowIfDatabaseRequired(err);
      log.error("customers-store", err.message, { message: "Error inserting customer into DB" });
    }
  }
  return addCustomer(data);
}

/** Fields a profile edit may change; `addressParts: null` clears the structured address. */
export type CustomerUpdates = Partial<Omit<Customer, "addressParts">> & { addressParts?: ShippingAddress | null };

export async function updateCustomerInDb(id: string, updates: CustomerUpdates): Promise<Customer | null> {
  const col = await getCollection("customers");
  if (col) {
    try {
      const existing = await col.findOne({ id });
      if (!existing) return null;

      const name = updates.name !== undefined ? updates.name.trim() : existing.name;
      const phone = updates.phone !== undefined ? updates.phone.trim() : existing.phone;
      const status = updates.status || existing.status;
      let address = updates.address !== undefined ? updates.address.trim() : existing.address;
      let parts: {
        address_line1: string | null;
        address_landmark: string | null;
        address_city: string | null;
        address_state: string | null;
        address_pincode: string | null;
      };
      if (updates.addressParts) {
        address = composeAddress(updates.addressParts);
        const a = updates.addressParts;
        parts = {
          address_line1: a.line1,
          address_landmark: a.landmark || null,
          address_city: a.city,
          address_state: a.state,
          address_pincode: a.pincode,
        };
      } else if (updates.addressParts === null || updates.address !== undefined) {
        parts = {
          address_line1: null,
          address_landmark: null,
          address_city: null,
          address_state: null,
          address_pincode: null,
        };
      } else {
        parts = {
          address_line1: existing.address_line1 ?? null,
          address_landmark: existing.address_landmark ?? null,
          address_city: existing.address_city ?? null,
          address_state: existing.address_state ?? null,
          address_pincode: existing.address_pincode ?? null,
        };
      }

      const updated = await col.findOneAndUpdate(
        { id },
        {
          $set: {
            name,
            phone,
            address,
            status,
            ...parts,
            updated_at: new Date().toISOString(),
          },
        },
        { returnDocument: "after" }
      );
      return mapDbRowToCustomer(updated);
    } catch (err: any) {
      rethrowIfDatabaseRequired(err);
      log.error("customers-store", err.message, { message: "Error updating customer in DB" });
    }
  }
  return updateCustomer(id, updates);
}

export async function deleteCustomerFromDb(id: string): Promise<boolean> {
  const col = await getCollection("customers");
  if (col) {
    try {
      const res = await col.deleteOne({ id });
      return res.deletedCount > 0;
    } catch (err: any) {
      rethrowIfDatabaseRequired(err);
      log.error("customers-store", err.message, { message: "Error deleting customer from DB" });
    }
  }
  return deleteCustomer(id);
}


export function getCustomCustomers(): Customer[] {
  try {
    if (!fs.existsSync(DATA_FILE)) {
      return [];
    }
    const content = fs.readFileSync(DATA_FILE, "utf-8");
    return JSON.parse(content || "[]");
  } catch (err) {
    log.error("customers-store", err, { message: "Error reading customers DB" });
    return [];
  }
}

export function saveCustomCustomers(customers: Customer[]): void {
  if (!jsonWritesAllowed()) return;
  try {
    const dir = path.dirname(DATA_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(DATA_FILE, JSON.stringify(customers, null, 2), "utf-8");
  } catch (err) {
    log.error("customers-store", err, { message: "Error saving customers DB" });
  }
}

// Compute live order counts and total spent for all customers
function attachLiveCustomerStats(customers: Customer[]): Customer[] {
  try {
    const allOrders = getAllOrders();
    return customers.map((c) => {
      const emailLower = (c.email || "").trim().toLowerCase();
      const phoneClean = (c.phone || "").replace(/\D/g, "");

      const matchingOrders = allOrders.filter((o) => {
        const orderEmail = (o.customer?.email || "").trim().toLowerCase();
        const orderPhone = (o.customer?.phone || "").replace(/\D/g, "");
        const emailMatch = emailLower && orderEmail && emailLower === orderEmail;
        const phoneMatch = phoneClean && orderPhone && (phoneClean.endsWith(orderPhone) || orderPhone.endsWith(phoneClean));
        return emailMatch || phoneMatch;
      });

      const ordersCount = matchingOrders.length;
      const totalSpent = matchingOrders
        .filter((o) => o.status !== "cancelled")
        .reduce((sum, o) => sum + (o.totalAmount || 0), 0);

      let status = c.status || "Active";
      if (status !== "Inactive") {
        if (totalSpent >= 10000) {
          status = "VIP";
        } else if (ordersCount === 0) {
          status = "New";
        } else {
          status = "Active";
        }
      }

      return {
        ...c,
        orders: ordersCount,
        spent: totalSpent,
        status,
      };
    });
  } catch {
    return customers;
  }
}

export function getAllCustomers(): Customer[] {
  const customers = getCustomCustomers();
  const withStats = attachLiveCustomerStats(customers);
  return withStats.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

export function getCustomerById(id: string): Customer | undefined {
  const all = getAllCustomers();
  return all.find((c) => c.id === id);
}

export function getCustomerByIdentifier(identifier: string): Customer | undefined {
  const customers = getCustomCustomers();
  const clean = identifier.trim().toLowerCase();
  const digits = identifier.replace(/\D/g, "");

  return customers.find((c) => {
    const emailMatch = c.email && c.email.toLowerCase() === clean;
    const phoneDigits = (c.phone || "").replace(/\D/g, "");
    const phoneMatch = digits && phoneDigits && (phoneDigits.endsWith(digits) || digits.endsWith(phoneDigits));
    return emailMatch || phoneMatch;
  });
}

export function addCustomer(data: {
  name: string;
  email: string;
  phone?: string;
  password?: string;
  address?: string;
}): { success: boolean; customer?: Customer; error?: string } {
  const customers = getCustomCustomers();
  const emailClean = data.email.trim().toLowerCase();

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(emailClean)) {
    return {
      success: false,
      error: "Please enter a valid email address (e.g. name@example.com).",
    };
  }

  const existing = customers.find((c) => c.email.toLowerCase() === emailClean);
  if (existing) {
    return {
      success: false,
      error: "An account with this email already exists. Please log in.",
    };
  }

  const now = new Date();
  const formattedDate = now.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  const newCustomer: Customer = {
    id: `cust-${Date.now()}`,
    name: data.name.trim() || "Valued Customer",
    email: emailClean,
    phone: data.phone?.trim() || "",
    password: data.password?.trim() ? hashPassword(data.password.trim()) : "",
    joined: formattedDate,
    createdAt: now.getTime(),
    orders: 0,
    spent: 0,
    status: "New",
    address: data.address?.trim() || "",
  };

  customers.unshift(newCustomer);
  saveCustomCustomers(customers);

  return { success: true, customer: newCustomer };
}

const NO_PASSWORD_ERROR = (c: Customer) =>
  c.provider === "google"
    ? "This account uses Google sign-in. Please use 'Continue with Google', or use Forgot Password to set a password."
    : "This account has no password yet. Please use 'Forgot Password' to set one.";

/** Shared password check for the DB flow. Upgrades legacy plain-text passwords to a hash on success. */
async function checkCustomerPassword(
  customer: Customer,
  attempt: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!customer.password) {
    return { ok: false, error: NO_PASSWORD_ERROR(customer) };
  }
  if (!verifyPassword(attempt, customer.password)) {
    return { ok: false, error: "Incorrect password. Please check your password and try again." };
  }
  if (needsRehash(customer.password)) {
    try {
      await setCustomerPassword(customer.id, attempt);
    } catch (err: any) {
      log.error("customers-store", err.message, { message: "customers-store rehash error" });
    }
  }
  return { ok: true };
}

/** Sets (hashes) a customer's password in the DB, or in the JSON store as a fallback. */
export async function setCustomerPassword(id: string, plain: string): Promise<boolean> {
  const hash = hashPassword(plain);
  const col = await getCollection("customers");
  if (col) {
    try {
      const res = await col.updateOne(
        { id },
        { $set: { password: hash, updated_at: new Date().toISOString() } }
      );
      if (res.matchedCount > 0) return true;
    } catch (err: any) {
      rethrowIfDatabaseRequired(err);
      log.error("customers-store", err.message, { message: "Error setting customer password in DB" });
    }
  }
  const all = getCustomCustomers();
  const idx = all.findIndex((c) => c.id === id);
  if (idx === -1) return false;
  all[idx].password = hash;
  saveCustomCustomers(all);
  return true;
}

/** Removes the password hash before a customer is sent to a browser. */
export function stripPassword<T extends { password?: string }>(customer: T): Omit<T, "password"> {
  const { password, ...rest } = customer;
  return rest;
}

export async function verifyCustomerCredentialsInDb(
  identifier: string,
  passwordAttempt: string
): Promise<{ success: boolean; customer?: Customer; error?: string }> {
  if (!identifier || !identifier.trim()) {
    return { success: false, error: "Please enter your email or mobile number." };
  }
  if (!passwordAttempt) {
    return { success: false, error: "Please enter your password." };
  }

  const customer = await getCustomerByIdentifierFromDb(identifier);
  if (!customer) {
    return {
      success: false,
      error: "No account found with this email. Please create an account first.",
    };
  }

  const check = await checkCustomerPassword(customer, passwordAttempt);
  if (!check.ok) {
    return { success: false, error: check.error };
  }

  const { password, ...safeCustomer } = customer;
  return { success: true, customer: safeCustomer as Customer };
}

export function verifyCustomerCredentials(
  identifier: string,
  passwordAttempt: string
): { success: boolean; customer?: Customer; error?: string } {
  if (!identifier || !identifier.trim()) {
    return { success: false, error: "Please enter your email or mobile number." };
  }
  if (!passwordAttempt) {
    return { success: false, error: "Please enter your password." };
  }

  const customer = getCustomerByIdentifier(identifier);
  if (!customer) {
    return {
      success: false,
      error: "No account found with this email. Please create an account first.",
    };
  }

  // Check password (hashed or legacy plain text; empty password never matches)
  if (!customer.password) {
    return { success: false, error: NO_PASSWORD_ERROR(customer) };
  }
  if (!verifyPassword(passwordAttempt, customer.password)) {
    return {
      success: false,
      error: "Incorrect password. Please check your password and try again.",
    };
  }
  if (needsRehash(customer.password)) {
    const all = getCustomCustomers();
    const idx = all.findIndex((c) => c.id === customer.id);
    if (idx >= 0) {
      all[idx].password = hashPassword(passwordAttempt);
      saveCustomCustomers(all);
    }
  }

  // Return customer without exposing password in response
  const { password, ...safeCustomer } = customer;
  return { success: true, customer: safeCustomer as Customer };
}

export function updateCustomer(
  id: string,
  updates: CustomerUpdates
): Customer | null {
  const customers = getCustomCustomers();
  const index = customers.findIndex((c) => c.id === id);
  if (index === -1) return null;

  const existing = customers[index];
  const { addressParts: nextParts, ...plainUpdates } = updates;
  const updated: Customer = {
    ...existing,
    ...plainUpdates,
    name: updates.name?.trim() || existing.name,
    email: updates.email ? updates.email.trim().toLowerCase() : existing.email,
    phone: updates.phone !== undefined ? updates.phone.trim() : existing.phone,
    status: updates.status || existing.status,
    address: updates.address !== undefined ? updates.address.trim() : existing.address,
  };
  if (nextParts) {
    updated.address = composeAddress(nextParts);
    updated.addressParts = nextParts;
  } else if (nextParts === null || updates.address !== undefined) {
    delete updated.addressParts;
  }

  customers[index] = updated;
  saveCustomCustomers(customers);
  return updated;
}

export function deleteCustomer(id: string): boolean {
  const customers = getCustomCustomers();
  const filtered = customers.filter((c) => c.id !== id);
  if (filtered.length !== customers.length) {
    saveCustomCustomers(filtered);
    return true;
  }
  return false;
}

export function findOrCreateGoogleCustomer(profile: {
  email: string;
  name: string;
  picture?: string;
  sub?: string;
}): Customer {
  const customers = getCustomCustomers();
  const emailClean = (profile.email || "").trim().toLowerCase();

  const existing = customers.find((c) => c.email && c.email.toLowerCase() === emailClean);
  if (existing) {
    if ((!existing.name || existing.name === "Valued Customer") && profile.name) {
      existing.name = profile.name.trim();
    }
    if (profile.picture) {
      existing.avatar = profile.picture;
    }
    existing.provider = "google";
    saveCustomCustomers(customers);
    return existing;
  }

  const now = new Date();
  const formattedDate = now.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  const newCustomer: Customer = {
    id: `cust-g-${Date.now()}`,
    name: profile.name?.trim() || "Google User",
    email: emailClean,
    phone: "",
    password: "",
    joined: formattedDate,
    createdAt: now.getTime(),
    orders: 0,
    spent: 0,
    status: "New",
    address: "",
    avatar: profile.picture || "",
    provider: "google",
  };

  customers.unshift(newCustomer);
  saveCustomCustomers(customers);

  return newCustomer;
}

export async function findOrCreateGoogleCustomerInDb(profile: {
  email: string;
  name: string;
  picture?: string;
  sub?: string;
}): Promise<Customer> {
  const emailClean = (profile.email || "").trim().toLowerCase();
  const col = await getCollection("customers");
  if (col) {
    try {
      const existingDoc = await col.findOne({ email: emailClean });
      if (existingDoc) {
        const existing = mapDbRowToCustomer(existingDoc);
        if (profile.picture) existing.avatar = profile.picture;
        existing.provider = "google";
        return existing;
      }

      const id = `cust-g-${Date.now()}`;
      const name = profile.name?.trim() || "Google User";
      const now = new Date();
      const joinedDate = now.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
      const doc = {
        id,
        name,
        email: emailClean,
        phone: "",
        password: "",
        address: "",
        orders_count: 0,
        total_spent: 0,
        status: "New",
        joined_date: joinedDate,
        created_at: now.toISOString(),
        createdAt: now.getTime(),
      };
      await col.insertOne(doc);
      const created = mapDbRowToCustomer(doc);
      created.avatar = profile.picture || "";
      created.provider = "google";
      return created;
    } catch (err: any) {
      rethrowIfDatabaseRequired(err);
      log.error("customers-store", err.message, { message: "Error in findOrCreateGoogleCustomerInDb" });
    }
  }
  return findOrCreateGoogleCustomer(profile);
}

