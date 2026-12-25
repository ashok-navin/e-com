import fs from "fs";
import path from "path";
import { getCollection } from "./db";
import { rethrowIfDatabaseRequired, jsonWritesAllowed } from "./data-mode";
import { log } from "./logger";

export interface ContactMessage {
  id: string;
  name: string;
  email: string;
  phone?: string;
  topic?: string;
  message: string;
  date: string;
  createdAt: number;
  status: "New" | "Read" | "Replied";
}

const MESSAGES_FILE = path.join(process.cwd(), "src", "data", "custom-messages.json");

export function mapDbRowToMessage(row: any): ContactMessage {
  let status: "New" | "Read" | "Replied" = "New";
  if (row.status === "Read") status = "Read";
  else if (row.status === "Replied") status = "Replied";
  else if (row.status === "Unread") status = "New";

  return {
    id: String(row.id),
    name: row.name,
    email: row.email,
    phone: row.phone || "",
    topic: row.topic || "General Inquiry",
    message: row.message,
    date: row.date_formatted || (row.created_at ? new Date(row.created_at).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }) : ""),
    createdAt: row.created_at ? new Date(row.created_at).getTime() : Date.now(),
    status,
  };
}

export async function getAllMessagesFromDb(): Promise<ContactMessage[]> {
  try {
    const col = await getCollection("contact_messages");
    if (col) {
      const rows = await col.find({}).sort({ createdAt: -1 }).toArray();
      return rows.map(mapDbRowToMessage);
    }
  } catch (err: any) {
    rethrowIfDatabaseRequired(err);
    log.error("messages-store", err.message, { message: "messages-store getAllMessagesFromDb error" });
  }
  return getAllMessages();
}

export async function addMessageToDb(data: {
  name: string;
  email: string;
  phone?: string;
  topic?: string;
  message: string;
}): Promise<{ success: boolean; message?: ContactMessage; error?: string }> {
  if (!data.name || !data.name.trim()) {
    return { success: false, error: "Name is required." };
  }
  if (!data.email || !data.email.trim()) {
    return { success: false, error: "Email is required." };
  }
  if (!data.message || !data.message.trim()) {
    return { success: false, error: "Message is required." };
  }

  const id = `msg-${Date.now()}`;
  const now = new Date();
  const dateStr = now.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  try {
    const col = await getCollection("contact_messages");
    if (col) {
      const doc = {
        id,
        name: data.name.trim(),
        email: data.email.trim(),
        phone: data.phone?.trim() || null,
        topic: data.topic?.trim() || "General Inquiry",
        message: data.message.trim(),
        date_formatted: dateStr,
        status: "New",
        created_at: now.toISOString(),
        createdAt: now.getTime(),
      };
      await col.insertOne(doc);
      return { success: true, message: mapDbRowToMessage(doc) };
    }
  } catch (err: any) {
    rethrowIfDatabaseRequired(err);
    log.error("messages-store", err.message, { message: "messages-store addMessageToDb error" });
  }

  return addMessage(data);
}

export async function updateMessageStatusInDb(
  id: string,
  status: "New" | "Read" | "Replied"
): Promise<ContactMessage | null> {
  try {
    const col = await getCollection("contact_messages");
    if (col) {
      const doc = await col.findOneAndUpdate(
        { id },
        { $set: { status } },
        { returnDocument: "after" }
      );
      if (doc) return mapDbRowToMessage(doc);
    }
  } catch (err: any) {
    rethrowIfDatabaseRequired(err);
    log.error("messages-store", err.message, { message: "messages-store updateMessageStatusInDb error" });
  }

  return updateMessageStatus(id, status);
}

export async function deleteMessageFromDb(id: string): Promise<boolean> {
  try {
    const col = await getCollection("contact_messages");
    if (col) {
      const res = await col.deleteOne({ id });
      return res.deletedCount > 0;
    }
  } catch (err: any) {
    rethrowIfDatabaseRequired(err);
    log.error("messages-store", err.message, { message: "messages-store deleteMessageFromDb error" });
  }

  return deleteMessage(id);
}

// ================= Legacy File Helpers (Fallback Only) =================
function ensureFile(): void {
  const dir = path.dirname(MESSAGES_FILE);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  if (!fs.existsSync(MESSAGES_FILE)) {
    fs.writeFileSync(MESSAGES_FILE, "[]", "utf-8");
  }
}

export function getAllMessages(): ContactMessage[] {
  ensureFile();
  try {
    const raw = fs.readFileSync(MESSAGES_FILE, "utf-8");
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

function saveMessages(messages: ContactMessage[]): void {
  if (!jsonWritesAllowed()) return;
  ensureFile();
  fs.writeFileSync(MESSAGES_FILE, JSON.stringify(messages, null, 2), "utf-8");
}

export function addMessage(data: {
  name: string;
  email: string;
  phone?: string;
  topic?: string;
  message: string;
}): { success: boolean; message?: ContactMessage; error?: string } {
  if (!data.name || !data.name.trim()) {
    return { success: false, error: "Name is required." };
  }
  if (!data.email || !data.email.trim()) {
    return { success: false, error: "Email is required." };
  }
  if (!data.message || !data.message.trim()) {
    return { success: false, error: "Message is required." };
  }

  const messages = getAllMessages();
  const now = new Date();
  const dateStr = now.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  const newMessage: ContactMessage = {
    id: `msg-${Date.now()}`,
    name: data.name.trim(),
    email: data.email.trim(),
    phone: data.phone?.trim() || "",
    topic: data.topic?.trim() || "General Inquiry",
    message: data.message.trim(),
    date: dateStr,
    createdAt: Date.now(),
    status: "New",
  };

  messages.unshift(newMessage);
  saveMessages(messages);
  return { success: true, message: newMessage };
}

export function updateMessageStatus(
  id: string,
  status: "New" | "Read" | "Replied"
): ContactMessage | null {
  const messages = getAllMessages();
  const index = messages.findIndex((m) => m.id === id);
  if (index === -1) return null;

  messages[index].status = status;
  saveMessages(messages);
  return messages[index];
}

export function deleteMessage(id: string): boolean {
  const messages = getAllMessages();
  const filtered = messages.filter((m) => m.id !== id);
  if (filtered.length === messages.length) return false;

  saveMessages(filtered);
  return true;
}
