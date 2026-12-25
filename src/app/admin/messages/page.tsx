"use client";

import React, { useState, useEffect } from "react";
import { AdminShell } from "@/components/admin/AdminShell";
import {
  MessageSquare,
  Search,
  Trash2,
  Eye,
  Mail,
  Phone,
  Clock,
  CheckCircle2,
  X,
  Loader2,
  RefreshCw,
  ExternalLink,
  Reply,
  Filter,
  User,
  Inbox,
} from "lucide-react";
import { ContactMessage } from "@/lib/messages-store";

const STATUS_BADGE: Record<string, { bg: string; text: string; border: string }> = {
  New: { bg: "bg-amber-50", text: "text-amber-800", border: "border-amber-200" },
  Read: { bg: "bg-blue-50", text: "text-blue-800", border: "border-blue-200" },
  Replied: { bg: "bg-brand-primaryLight", text: "text-brand-primaryDark", border: "border-brand-cream200" },
};

export default function AdminMessagesPage() {
  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [selectedMessage, setSelectedMessage] = useState<ContactMessage | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [stats, setStats] = useState({ total: 0, newCount: 0, readCount: 0, repliedCount: 0 });

  const fetchMessages = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/contact");
      const data = await res.json();
      if (data.success && Array.isArray(data.messages)) {
        setMessages(data.messages);
        if (data.stats) setStats(data.stats);
      }
    } catch (err) {
      console.error("Failed to load contact messages:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMessages();
  }, []);

  const handleUpdateStatus = async (id: string, newStatus: "New" | "Read" | "Replied") => {
    try {
      const res = await fetch("/api/contact", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status: newStatus }),
      });
      const data = await res.json();
      if (data.success) {
        setMessages((prev) =>
          prev.map((m) => (m.id === id ? { ...m, status: newStatus } : m))
        );
        if (selectedMessage && selectedMessage.id === id) {
          setSelectedMessage((prev) => (prev ? { ...prev, status: newStatus } : null));
        }
      }
    } catch (err) {
      console.error("Failed to update status:", err);
    }
  };

  const handleDelete = async (id: string, name: string) => {
    if (!confirm(`Are you sure you want to delete inquiry from "${name}"?`)) return;

    setDeletingId(id);
    try {
      const res = await fetch(`/api/contact?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (data.success) {
        setMessages((prev) => prev.filter((m) => m.id !== id));
        if (selectedMessage?.id === id) setSelectedMessage(null);
      }
    } catch (err) {
      console.error("Failed to delete message:", err);
    } finally {
      setDeletingId(null);
    }
  };

  const handleOpenMessage = (msg: ContactMessage) => {
    setSelectedMessage(msg);
    if (msg.status === "New") {
      handleUpdateStatus(msg.id, "Read");
    }
  };

  const filteredMessages = messages.filter((m) => {
    const matchesSearch =
      m.name.toLowerCase().includes(search.toLowerCase()) ||
      m.email.toLowerCase().includes(search.toLowerCase()) ||
      (m.phone && m.phone.includes(search)) ||
      (m.topic && m.topic.toLowerCase().includes(search.toLowerCase())) ||
      m.message.toLowerCase().includes(search.toLowerCase());

    const matchesStatus = statusFilter === "All" || m.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  return (
    <AdminShell title="Inquiries">
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-[#0F2942]">Customer Inquiries & Messages</h1>
            <p className="text-sm text-stone-500">
              Messages received from the storefront contact form in real-time.
            </p>
          </div>
          <button
            onClick={fetchMessages}
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-stone-200 text-stone-700 hover:text-[#0284C7] text-xs font-semibold shadow-xs transition cursor-pointer self-start sm:self-auto"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
          </button>
        </div>

        {/* Stats Row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl p-4 border border-stone-200/90 shadow-xs flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-stone-100 text-stone-700 flex items-center justify-center shrink-0">
              <Inbox className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[11px] font-bold text-stone-500 uppercase tracking-wider">Total Messages</p>
              <p className="text-xl font-bold text-[#0F2942]">{messages.length}</p>
            </div>
          </div>

          <div className="bg-white rounded-2xl p-4 border border-stone-200/90 shadow-xs flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
              <MessageSquare className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[11px] font-bold text-stone-500 uppercase tracking-wider">New Inquiries</p>
              <p className="text-xl font-bold text-amber-700">
                {messages.filter((m) => m.status === "New").length}
              </p>
            </div>
          </div>

          <div className="bg-white rounded-2xl p-4 border border-stone-200/90 shadow-xs flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
              <Eye className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[11px] font-bold text-stone-500 uppercase tracking-wider">Read</p>
              <p className="text-xl font-bold text-blue-700">
                {messages.filter((m) => m.status === "Read").length}
              </p>
            </div>
          </div>

          <div className="bg-white rounded-2xl p-4 border border-stone-200/90 shadow-xs flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-brand-primaryLight text-[#0284C7] flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[11px] font-bold text-stone-500 uppercase tracking-wider">Replied</p>
              <p className="text-xl font-bold text-[#0284C7]">
                {messages.filter((m) => m.status === "Replied").length}
              </p>
            </div>
          </div>
        </div>

        {/* Filters & Search */}
        <div className="bg-white rounded-2xl border border-stone-200/90 p-4 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="relative w-full sm:w-80">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#736C66]" />
            <input
              type="text"
              placeholder="Search by name, email, phone, topic..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-4 py-2 text-xs rounded-xl border border-stone-200 bg-stone-50 focus:outline-none focus:border-[#0284C7] focus:bg-white"
            />
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <Filter className="w-4 h-4 text-[#736C66] shrink-0" />
            <span className="text-xs font-bold text-stone-600">Status:</span>
            <div className="flex bg-stone-100 p-1 rounded-xl text-xs">
              {["All", "New", "Read", "Replied"].map((st) => (
                <button
                  key={st}
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-1 rounded-lg font-semibold transition cursor-pointer ${
                    statusFilter === st
                      ? "bg-white text-[#0284C7] shadow-xs"
                      : "text-stone-600 hover:text-stone-900"
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Inquiries Table / List */}
        <div className="bg-white rounded-2xl border border-stone-200/90 overflow-hidden shadow-xs">
          {loading ? (
            <div className="p-16 text-center text-[#736C66]">
              <Loader2 className="w-7 h-7 animate-spin text-[#0284C7] mx-auto mb-2" />
              <span className="text-xs">Loading customer inquiries...</span>
            </div>
          ) : filteredMessages.length === 0 ? (
            <div className="p-16 text-center text-[#736C66] space-y-2">
              <MessageSquare className="w-10 h-10 text-stone-300 mx-auto" />
              <p className="text-sm font-semibold text-stone-600">No contact messages found</p>
              <p className="text-xs text-[#736C66] max-w-sm mx-auto">
                When customers submit the contact form on your storefront, their inquiries will appear here.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-stone-50 border-b border-stone-200 text-stone-600 font-bold uppercase tracking-wider">
                  <tr>
                    <th className="py-3 px-4">Customer</th>
                    <th className="py-3 px-3">Contact</th>
                    <th className="py-3 px-3">Topic</th>
                    <th className="py-3 px-4">Message Snippet</th>
                    <th className="py-3 px-3">Received</th>
                    <th className="py-3 px-3 text-center">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 bg-white">
                  {filteredMessages.map((msg) => {
                    const badge = STATUS_BADGE[msg.status] || STATUS_BADGE.New;

                    return (
                      <tr
                        key={msg.id}
                        className={`hover:bg-stone-50/70 transition cursor-pointer ${
                          msg.status === "New" ? "bg-amber-50/20 font-medium" : ""
                        }`}
                        onClick={() => handleOpenMessage(msg)}
                      >
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-full bg-[#0284C7]/10 text-[#0284C7] font-bold flex items-center justify-center shrink-0">
                              {msg.name[0].toUpperCase()}
                            </div>
                            <span className="font-bold text-[#0F2942]">{msg.name}</span>
                          </div>
                        </td>

                        <td className="py-3.5 px-3 space-y-0.5">
                          <div className="flex items-center gap-1.5 text-stone-600">
                            <Mail className="w-3 h-3 text-[#736C66]" />
                            <span>{msg.email}</span>
                          </div>
                          {msg.phone && (
                            <div className="flex items-center gap-1.5 text-stone-500">
                              <Phone className="w-3 h-3 text-[#736C66]" />
                              <span>{msg.phone}</span>
                            </div>
                          )}
                        </td>

                        <td className="py-3.5 px-3">
                          <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-stone-100 text-stone-700">
                            {msg.topic || "General"}
                          </span>
                        </td>

                        <td className="py-3.5 px-4 max-w-xs">
                          <p className="text-stone-600 truncate">{msg.message}</p>
                        </td>

                        <td className="py-3.5 px-3 text-[#736C66] font-mono text-[11px] whitespace-nowrap">
                          {msg.date}
                        </td>

                        <td className="py-3.5 px-3 text-center" onClick={(e) => e.stopPropagation()}>
                          <select
                            value={msg.status}
                            onChange={(e) =>
                              handleUpdateStatus(msg.id, e.target.value as "New" | "Read" | "Replied")
                            }
                            className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition cursor-pointer ${badge.bg} ${badge.text} ${badge.border}`}
                          >
                            <option value="New">New</option>
                            <option value="Read">Read</option>
                            <option value="Replied">Replied</option>
                          </select>
                        </td>

                        <td className="py-3.5 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-end gap-1">
                            <button
                              onClick={() => handleOpenMessage(msg)}
                              className="p-1.5 text-[#736C66] hover:text-[#0284C7] hover:bg-brand-primaryLight rounded-lg transition cursor-pointer"
                              title="View details"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleDelete(msg.id, msg.name)}
                              disabled={deletingId === msg.id}
                              className="p-1.5 text-[#736C66] hover:text-red-500 hover:bg-red-50 rounded-lg transition"
                              title="Delete inquiry"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* ── View Inquiry Modal ── */}
      {selectedMessage && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-lg rounded-3xl overflow-hidden shadow-2xl border border-stone-200 animate-enter-scale">
            {/* Modal Header */}
            <div className="bg-[#0284C7] text-white px-6 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-5 h-5 text-brand-cream200" />
                <h3 className="font-serif font-bold text-base">Customer Inquiry Details</h3>
              </div>
              <button
                onClick={() => setSelectedMessage(null)}
                className="p-1 rounded-lg hover:bg-white/10 text-white/80 hover:text-white transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Content */}
            <div className="p-6 space-y-4">
              <div className="flex items-start justify-between pb-3 border-b border-stone-100">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-brand-primaryLight text-[#0284C7] font-bold text-xl flex items-center justify-center">
                    {selectedMessage.name[0].toUpperCase()}
                  </div>
                  <div>
                    <h4 className="font-serif font-bold text-base text-[#0F2942]">
                      {selectedMessage.name}
                    </h4>
                    <p className="text-xs text-[#736C66] flex items-center gap-1 mt-0.5">
                      <Clock className="w-3.5 h-3.5" /> Received on {selectedMessage.date}
                    </p>
                  </div>
                </div>

                <span
                  className={`text-xs font-bold px-3 py-1 rounded-full border ${
                    STATUS_BADGE[selectedMessage.status]?.bg || "bg-stone-50"
                  } ${STATUS_BADGE[selectedMessage.status]?.text || "text-stone-700"}`}
                >
                  {selectedMessage.status}
                </span>
              </div>

              {/* Contact Information Card */}
              <div className="bg-stone-50 rounded-2xl p-4 text-xs space-y-2 border border-stone-200/60">
                <div className="flex items-center justify-between">
                  <span className="text-stone-500 flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5 text-[#736C66]" /> Email:
                  </span>
                  <a
                    href={`mailto:${selectedMessage.email}`}
                    className="font-semibold text-[#0284C7] hover:underline"
                  >
                    {selectedMessage.email}
                  </a>
                </div>

                {selectedMessage.phone && (
                  <div className="flex items-center justify-between">
                    <span className="text-stone-500 flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-[#736C66]" /> Mobile:
                    </span>
                    <a
                      href={`tel:${selectedMessage.phone}`}
                      className="font-semibold text-stone-800 hover:underline"
                    >
                      +91 {selectedMessage.phone}
                    </a>
                  </div>
                )}

                <div className="flex items-center justify-between">
                  <span className="text-stone-500">Topic / Category:</span>
                  <span className="font-bold text-stone-800 bg-white px-2.5 py-0.5 rounded-md border border-stone-200">
                    {selectedMessage.topic || "General Inquiry"}
                  </span>
                </div>
              </div>

              {/* Message Content */}
              <div>
                <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-2">
                  Customer Message
                </label>
                <div className="p-4 rounded-2xl bg-brand-primaryLight/30 border border-brand-primaryLight text-stone-800 text-xs sm:text-sm leading-relaxed whitespace-pre-wrap min-h-[100px]">
                  {selectedMessage.message}
                </div>
              </div>
            </div>

            {/* Modal Actions */}
            <div className="bg-stone-50 px-6 py-3.5 border-t border-stone-100 flex items-center justify-end">
              <button
                onClick={() => setSelectedMessage(null)}
                className="px-5 py-2 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-bold transition shadow-xs cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
