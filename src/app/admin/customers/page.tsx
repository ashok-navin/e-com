"use client";
import React, { useState, useEffect, useMemo } from "react";
import { AdminShell } from "@/components/admin/AdminShell";
import { useAdminAuth } from "@/context/AdminAuthContext";
import { AdminToast, useAdminToast } from "@/components/admin/ui/AdminToast";
import { ConfirmDialog } from "@/components/admin/ui/ConfirmDialog";
import { OrderStatusPill, PaymentStatusPill } from "@/components/admin/ui/StatusPill";
import {
  Search,
  Mail,
  Phone,
  ShoppingCart,
  Eye,
  Trash2,
  X,
  Users,
  Loader2,
  RefreshCw,
  Calendar,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
} from "lucide-react";
import Link from "next/link";
import { Customer, Order } from "@/types";

/** Orders placed by this customer: linked account id, or the account's email address. */
function ordersOf(c: Customer, orders: Order[]): Order[] {
  const email = (c.email || "").trim().toLowerCase();
  return orders.filter(
    (o) => o.customerId === c.id || (!!email && (o.customer?.email || "").trim().toLowerCase() === email)
  );
}

const STATUS_COLORS: Record<string, string> = {
  Active: "bg-brand-primaryLight text-brand-primaryDark border-brand-cream200",
  New: "bg-blue-100 text-blue-800 border-blue-200",
  VIP: "bg-purple-100 text-purple-800 border-purple-200",
  Inactive: "bg-stone-100 text-stone-600 border-stone-200",
};

export default function AdminCustomersPage() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All Status");
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Customer | null>(null);
  const [deleteError, setDeleteError] = useState("");
  const { toast, showToast, dismissToast } = useAdminToast();
  const { can } = useAdminAuth();
  const canManage = can("customers.manage");
  const canSeeOrders = can("orders.view");
  const [orders, setOrders] = useState<Order[] | null>(null);

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const fetchCustomers = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/customers");
      const data = await res.json();
      if (data.success && Array.isArray(data.customers)) {
        setCustomers(data.customers);
      }
    } catch (err) {
      console.error("Failed to fetch customers:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCustomers();
  }, []);

  // Orders (including archived) so order counts and delete checks use the real order records
  useEffect(() => {
    if (!canSeeOrders) return;
    let cancelled = false;
    fetch("/api/orders?archived=1", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.success && Array.isArray(data.orders)) setOrders(data.orders);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [canSeeOrders]);

  /** Best known order count: real order records when we can read them, else the stored counter. */
  const orderCount = (c: Customer) => Math.max(orders ? ordersOf(c, orders).length : 0, c.orders || 0);
  const selectedOrders = useMemo(
    () => (selectedCustomer && orders ? ordersOf(selectedCustomer, orders) : []),
    [selectedCustomer, orders]
  );

  /* ── Update customer status ── */
  const handleUpdateStatus = async (id: string, newStatus: Customer["status"]) => {
    setUpdatingStatus(true);
    try {
      const res = await fetch("/api/customers", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status: newStatus }),
      });
      const data = await res.json();
      if (data.success && data.customer) {
        setCustomers((prev) =>
          prev.map((c) => (c.id === id ? { ...c, status: newStatus } : c))
        );
        if (selectedCustomer?.id === id) {
          setSelectedCustomer({ ...selectedCustomer, status: newStatus });
        }
        showToast(`Status updated to ${newStatus}`);
      } else {
        showToast("Status not updated: " + (data.error || `HTTP ${res.status}`), "error");
      }
    } catch (err) {
      console.error("Update error:", err);
      showToast("Status not updated: network error.", "error");
    } finally {
      setUpdatingStatus(false);
    }
  };

  /* ── Delete customer (only accounts without orders; orders are accounting records) ── */
  const handleDeleteCustomer = async () => {
    const target = deleteTarget;
    if (!target || orderCount(target) > 0) return;
    const { id, name } = target;
    setDeletingId(id);
    setDeleteError("");
    try {
      const res = await fetch(`/api/customers?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        setCustomers((prev) => prev.filter((c) => c.id !== id));
        if (selectedCustomer?.id === id) {
          setSelectedCustomer(null);
        }
        setDeleteTarget(null);
        showToast(`Customer account "${name}" deleted.`);
      } else {
        setDeleteError(data.error || `The account was not deleted (HTTP ${res.status}).`);
      }
    } catch (err) {
      console.error("Delete error:", err);
      setDeleteError("The account was not deleted: network error.");
    } finally {
      setDeletingId(null);
    }
  };

  /* ── Filter customers ── */
  const filtered = customers.filter((c) => {
    const s = search.toLowerCase();
    const matchSearch =
      c.name.toLowerCase().includes(s) ||
      c.email.toLowerCase().includes(s) ||
      (c.phone && c.phone.toLowerCase().includes(s));

    const matchStatus = statusFilter === "All Status" || c.status === statusFilter;
    return matchSearch && matchStatus;
  });

  // Dynamic counts
  const totalCount = customers.length;
  const activeCount = customers.filter((c) => c.status === "Active").length;
  const vipCount = customers.filter((c) => c.status === "VIP").length;
  const newCount = customers.filter((c) => c.status === "New").length;

  // Pagination
  const totalFiltered = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalFiltered / pageSize));
  const validCurrentPage = Math.min(currentPage, totalPages);
  const startIndex = (validCurrentPage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, totalFiltered);
  const paginatedCustomers = filtered.slice(startIndex, endIndex);

  const paginationItems: (number | string)[] = (() => {
    if (totalPages <= 5) return Array.from({ length: totalPages }, (_, i) => i + 1);
    if (validCurrentPage <= 3) return [1, 2, 3, "...", totalPages];
    if (validCurrentPage >= totalPages - 2) return [1, "...", totalPages - 2, totalPages - 1, totalPages];
    return [1, "...", validCurrentPage - 1, validCurrentPage, validCurrentPage + 1, "...", totalPages];
  })();

  return (
    <AdminShell title="Customers">
      <AdminToast toast={toast} onDismiss={dismissToast} />

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
        <div>
          <h1 className="text-xl font-bold text-[#0F2942]">Customers</h1>
          <p className="text-sm text-stone-500">
            View and manage your registered store customer base.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={fetchCustomers}
            title="Refresh Customers"
            className="p-2.5 rounded-xl border border-stone-200 bg-white hover:bg-stone-50 text-stone-600 transition"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin text-[#0284C7]" : ""}`} />
          </button>
          <div className="flex items-center gap-2 text-sm text-stone-600 bg-white border border-stone-200 rounded-xl px-4 py-2 shadow-xs">
            <span className="font-bold text-[#0284C7]">{totalCount}</span> total customers
          </div>
        </div>
      </div>

      {/* Live Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
        {[
          { label: "Total", value: totalCount, color: "text-[#0284C7]" },
          { label: "Active", value: activeCount, color: "text-brand-primary" },
          { label: "VIP", value: vipCount, color: "text-purple-600" },
          { label: "New", value: newCount, color: "text-blue-600" },
        ].map((s) => (
          <div key={s.label} className="bg-white rounded-xl p-4 border border-stone-100 shadow-xs">
            <p className="text-xs text-stone-500 font-medium">{s.label}</p>
            <p className={`text-2xl font-bold mt-1 ${s.color}`}>{s.value}</p>
          </div>
        ))}
      </div>

      {/* Search and Status Filters */}
      <div className="flex flex-col sm:flex-row gap-3 mb-4">
        <div className="relative flex-1 max-w-xs">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#736C66]" />
          <input
            type="text"
            placeholder="Search by name, email, phone..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full pl-9 pr-4 py-2 text-sm rounded-lg border border-stone-200 bg-white focus:outline-none focus:border-[#0284C7] transition"
          />
        </div>
        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setCurrentPage(1);
          }}
          className="px-3 py-2 text-sm rounded-lg border border-stone-200 bg-white text-stone-600 focus:outline-none focus:border-[#0284C7]"
        >
          <option>All Status</option>
          <option>Active</option>
          <option>VIP</option>
          <option>New</option>
          <option>Inactive</option>
        </select>
      </div>

      {/* Customers Table */}
      <div className="bg-white rounded-2xl border border-stone-100 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-[#736C66] flex flex-col items-center justify-center gap-2">
            <Loader2 className="w-6 h-6 animate-spin text-[#0284C7]" />
            <span className="text-sm">Loading customers from database...</span>
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center text-[#736C66]">
            <Users className="w-12 h-12 text-stone-300 mx-auto mb-2" />
            <p className="font-semibold text-stone-700 text-base mb-1">
              {customers.length === 0 ? "No registered customers yet" : "No customers matching search"}
            </p>
            <p className="text-xs text-[#736C66] max-w-sm mx-auto mb-5">
              {customers.length === 0
                ? "When users create an account on the storefront (/login), their profile will appear here immediately."
                : "Try clearing your search query or filter."}
            </p>
            {customers.length === 0 && (
              <Link
                href="/login"
                target="_blank"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#0284C7] text-white text-xs font-bold shadow-md hover:bg-[#0369A1] transition"
              >
                <ShieldCheck className="w-3.5 h-3.5" /> Test Customer Sign Up
              </Link>
            )}
          </div>
        ) : (
          <>
            {/* Mobile Card View */}
            <div className="md:hidden divide-y divide-stone-100">
              {paginatedCustomers.map((c) => (
                <div key={c.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-full bg-[#E0F2FE] text-[#0284C7] flex items-center justify-center font-bold text-sm shrink-0 border border-[#0284C7]/20">
                        {c.name ? c.name[0].toUpperCase() : "U"}
                      </div>
                      <div className="min-w-0">
                        <p className="font-bold text-sm text-[#0F2942] truncate">{c.name}</p>
                        <p className="text-xs text-stone-600 truncate">{c.email}</p>
                        {c.phone && <p className="text-xs text-[#736C66]">{c.phone}</p>}
                      </div>
                    </div>
                    <select
                      value={c.status}
                      aria-label={`Status for ${c.name}`}
                      disabled={!canManage}
                      onChange={(e) => handleUpdateStatus(c.id, e.target.value as Customer["status"])}
                      className={`shrink-0 text-xs px-2.5 py-1 rounded-full font-semibold border ${
                        STATUS_COLORS[c.status] || "bg-stone-100 text-stone-700"
                      }`}
                    >
                      <option value="Active">Active</option>
                      <option value="VIP">VIP</option>
                      <option value="New">New</option>
                      <option value="Inactive">Inactive</option>
                    </select>
                  </div>

                  <div className="flex items-center justify-between text-xs text-stone-600">
                    <span>{orderCount(c)} orders · Joined {c.joined}</span>
                    <span className="font-bold text-sm text-[#0284C7]">
                      ₹{(c.spent || 0).toLocaleString("en-IN")}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setSelectedCustomer(c)}
                      className="flex-1 min-h-[38px] px-3 py-1.5 rounded-xl bg-[#0284C7] text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                    >
                      <Eye className="w-3.5 h-3.5" /> View Profile
                    </button>
                    {canManage && (
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteError("");
                          setDeleteTarget(c);
                        }}
                        disabled={deletingId === c.id}
                        className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-red-50 text-red-600 text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
                      >
                        {deletingId === c.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="w-3.5 h-3.5" />
                        )}
                        Delete
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table View */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-stone-100 bg-stone-50">
                  <th className="text-left text-xs font-semibold text-stone-500 px-4 py-3 uppercase tracking-wider">
                    Customer
                  </th>
                  <th className="text-left text-xs font-semibold text-stone-500 px-4 py-3 uppercase tracking-wider">
                    Contact
                  </th>
                  <th className="text-center text-xs font-semibold text-stone-500 px-4 py-3 uppercase tracking-wider">
                    Orders
                  </th>
                  <th className="text-right text-xs font-semibold text-stone-500 px-4 py-3 uppercase tracking-wider">
                    Total Spent
                  </th>
                  <th className="text-left text-xs font-semibold text-stone-500 px-4 py-3 uppercase tracking-wider">
                    Joined
                  </th>
                  <th className="text-center text-xs font-semibold text-stone-500 px-4 py-3 uppercase tracking-wider">
                    Status
                  </th>
                  <th className="text-center text-xs font-semibold text-stone-500 px-4 py-3 uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-50">
                {paginatedCustomers.map((c) => (
                  <tr key={c.id} className="hover:bg-stone-50/50 transition-colors">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full bg-[#E0F2FE] text-[#0284C7] flex items-center justify-center font-bold text-sm shrink-0 border border-[#0284C7]/20">
                          {c.name ? c.name[0].toUpperCase() : "U"}
                        </div>
                        <div>
                          <button
                            onClick={() => setSelectedCustomer(c)}
                            className="font-semibold text-[#0F2942] hover:text-[#0284C7] transition-colors text-left"
                          >
                            {c.name}
                          </button>
                          <p className="text-[11px] text-[#736C66]">ID: {c.id}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-stone-700 flex items-center gap-1.5 text-xs">
                        <Mail className="w-3 h-3 text-[#736C66]" /> {c.email}
                      </p>
                      {c.phone && (
                        <p className="text-[#736C66] flex items-center gap-1.5 text-xs mt-0.5">
                          <Phone className="w-3 h-3 text-[#736C66]" /> {c.phone}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span className="inline-flex items-center gap-1 font-semibold text-stone-700 bg-stone-100 px-2.5 py-0.5 rounded-md text-xs">
                        <ShoppingCart className="w-3 h-3 text-[#736C66]" aria-hidden="true" /> {orderCount(c)}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-bold text-[#0284C7] text-right whitespace-nowrap">
                      ₹{(c.spent || 0).toLocaleString("en-IN")}
                    </td>
                    <td className="px-4 py-3 text-stone-500 text-xs whitespace-nowrap">
                      {c.joined}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <select
                        value={c.status}
                        aria-label={`Status for ${c.name}`}
                        disabled={!canManage}
                        onChange={(e) => handleUpdateStatus(c.id, e.target.value as Customer["status"])}
                        className={`text-xs px-2.5 py-1 rounded-full font-semibold border cursor-pointer focus:outline-none transition-colors ${
                          STATUS_COLORS[c.status] || "bg-stone-100 text-stone-700"
                        }`}
                      >
                        <option value="Active">Active</option>
                        <option value="VIP">VIP</option>
                        <option value="New">New</option>
                        <option value="Inactive">Inactive</option>
                      </select>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          onClick={() => setSelectedCustomer(c)}
                          title="View Customer Profile"
                          className="p-1.5 rounded-lg hover:bg-brand-primaryLight text-stone-500 hover:text-[#0284C7] transition-colors"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        {canManage && (
                        <button
                          onClick={() => {
                            setDeleteError("");
                            setDeleteTarget(c);
                          }}
                          disabled={deletingId === c.id}
                          title="Delete Customer"
                          aria-label={`Delete customer ${c.name}`}
                          className="p-1.5 rounded-lg hover:bg-red-50 text-[#736C66] hover:text-red-500 transition-colors"
                        >
                          {deletingId === c.id ? (
                            <Loader2 className="w-4 h-4 animate-spin text-red-500" />
                          ) : (
                            <Trash2 className="w-4 h-4" />
                          )}
                        </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          </>
        )}

        {/* Pagination Bar */}
        {!loading && filtered.length > 0 && (
          <div className="px-4 py-3 border-t border-stone-100 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-stone-500">
            <span>
              Showing {startIndex + 1}–{endIndex} of {totalFiltered} customers
            </span>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={validCurrentPage <= 1}
                aria-label="Previous page"
                className="p-1.5 rounded-lg border border-stone-200 hover:bg-stone-50 disabled:opacity-40 transition"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              </button>
              {paginationItems.map((n, idx) =>
                typeof n === "number" ? (
                  <button
                    key={n}
                    onClick={() => setCurrentPage(n)}
                    className={`w-7 h-7 rounded-lg text-xs font-semibold transition ${
                      n === validCurrentPage
                        ? "bg-[#0284C7] text-white shadow-xs"
                        : "hover:bg-stone-100 text-stone-600"
                    }`}
                  >
                    {n}
                  </button>
                ) : (
                  <span key={`dots-${idx}`} className="w-5 text-center text-xs text-[#736C66] font-bold select-none">
                    ...
                  </span>
                )
              )}
              <button
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={validCurrentPage >= totalPages}
                aria-label="Next page"
                className="p-1.5 rounded-lg border border-stone-200 hover:bg-stone-50 disabled:opacity-40 transition"
              >
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ──────────────────────────────────────────────────────────
          CUSTOMER DETAILS MODAL
      ────────────────────────────────────────────────────────── */}
      {selectedCustomer && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-enter">
          <div role="dialog" aria-modal="true" aria-label={`Customer ${selectedCustomer.name}`} className="bg-white rounded-3xl max-w-lg w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-stone-200 flex flex-col">
            {/* Modal Header */}
            <div className="px-6 py-5 bg-[#0d3d0d] text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-full bg-brand-primary/20 border border-brand-gold text-brand-gold flex items-center justify-center text-lg font-bold">
                  {selectedCustomer.name[0].toUpperCase()}
                </div>
                <div>
                  <h2 className="text-base font-bold text-white">{selectedCustomer.name}</h2>
                  <p className="text-xs text-brand-cream200/80 font-mono">ID: {selectedCustomer.id}</p>
                </div>
              </div>
              <button
                onClick={() => setSelectedCustomer(null)}
                aria-label="Close customer details"
                className="w-10 h-10 flex items-center justify-center rounded-full bg-white/10 hover:bg-white/20 text-white transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3 bg-stone-50 p-3.5 rounded-2xl border border-stone-100">
                <div>
                  <span className="text-[#736C66] block text-[11px]">Total Orders Placed</span>
                  <span className="font-bold text-stone-800 text-sm flex items-center gap-1 mt-0.5">
                    <ShoppingCart className="w-3.5 h-3.5 text-[#0284C7]" aria-hidden="true" /> {orderCount(selectedCustomer)} order{orderCount(selectedCustomer) === 1 ? "" : "s"}
                  </span>
                </div>
                <div>
                  <span className="text-[#736C66] block text-[11px]">Lifetime Spend</span>
                  <span className="font-bold text-[#0284C7] text-sm flex items-center gap-0.5 mt-0.5">
                    ₹{(selectedCustomer.spent || 0).toLocaleString("en-IN")}
                  </span>
                </div>
              </div>

              {/* Contact Information */}
              <div className="space-y-2 border border-stone-200/80 p-4 rounded-2xl bg-white">
                <span className="text-xs font-bold text-stone-800 block uppercase tracking-wider text-[10px]">
                  Contact Information
                </span>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between py-1 border-b border-stone-100">
                    <span className="text-[#736C66] flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5 text-[#0284C7]" /> Email Address:
                    </span>
                    <span className="font-semibold text-stone-800">{selectedCustomer.email}</span>
                  </div>
                  <div className="flex items-center justify-between py-1 border-b border-stone-100">
                    <span className="text-[#736C66] flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-[#0284C7]" /> Phone:
                    </span>
                    <span className="font-semibold text-stone-800">
                      {selectedCustomer.phone || "Not provided"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-1">
                    <span className="text-[#736C66] flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-[#0284C7]" /> Joined Store:
                    </span>
                    <span className="font-semibold text-stone-800">{selectedCustomer.joined}</span>
                  </div>
                </div>
              </div>

              {/* Delivery Address */}
              {selectedCustomer.address && (
                <div className="border border-stone-200/80 p-4 rounded-2xl bg-white space-y-1">
                  <span className="text-xs font-bold text-stone-800 block uppercase tracking-wider text-[10px]">
                    Delivery Address
                  </span>
                  <p className="text-stone-600 whitespace-pre-line leading-relaxed">
                    {selectedCustomer.address}
                  </p>
                </div>
              )}

              {/* Orders with lifecycle labels */}
              {canSeeOrders && (
                <div className="border border-stone-200/80 p-4 rounded-2xl bg-white space-y-2">
                  <span className="font-bold text-stone-800 block uppercase tracking-wider text-[10px]">Orders</span>
                  {orders === null ? (
                    <p className="text-[#736C66]">Loading orders…</p>
                  ) : selectedOrders.length === 0 ? (
                    <p className="text-stone-500">No orders found for this account&apos;s ID or email.</p>
                  ) : (
                    <ul className="divide-y divide-stone-100 max-h-48 overflow-y-auto">
                      {selectedOrders.map((o) => (
                        <li key={o.id} className="py-1.5 flex flex-wrap items-center justify-between gap-2">
                          <span>
                            <span className="font-mono font-semibold text-stone-800">{o.id}</span>
                            <span className="text-[#736C66] ml-2">{o.date}</span>
                            {o.archivedAt && <span className="text-[#736C66] ml-2">(archived)</span>}
                          </span>
                          <span className="flex items-center gap-1.5">
                            <OrderStatusPill status={o.status} />
                            <PaymentStatusPill status={o.paymentStatus} />
                            <span className="font-semibold tabular-nums">₹{(o.totalAmount || 0).toLocaleString("en-IN")}</span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {/* Status Selector */}
              <div className="bg-brand-primaryLight/60 p-3.5 rounded-2xl border border-brand-cream200/60 flex items-center justify-between">
                <div>
                  <span className="font-bold text-emerald-950 block text-xs">Customer Status</span>
                  <span className="text-[11px] text-brand-primaryDark">
                    Control VIP, Active or Inactive flags
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={selectedCustomer.status}
                    onChange={(e) => handleUpdateStatus(selectedCustomer.id, e.target.value as Customer["status"])}
                    disabled={updatingStatus || !canManage}
                    aria-label="Customer status"
                    className="px-3 py-1.5 rounded-xl border border-brand-gold bg-white font-bold text-xs text-stone-800 focus:outline-none"
                  >
                    <option value="Active">Active</option>
                    <option value="VIP">VIP</option>
                    <option value="New">New</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                  {updatingStatus && <Loader2 className="w-4 h-4 animate-spin text-[#0284C7]" />}
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-3.5 bg-stone-50 border-t border-stone-200 flex items-center justify-end">
              <button
                type="button"
                onClick={() => setSelectedCustomer(null)}
                className="px-5 py-2 rounded-xl bg-[#0284C7] text-white text-xs font-bold hover:bg-[#0369A1] transition"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Delete: blocked when the customer has orders */}
      <ConfirmDialog
        open={!!deleteTarget && orderCount(deleteTarget) > 0}
        title={`${deleteTarget?.name ?? "This customer"} can't be deleted`}
        cancelLabel="Close"
        confirmLabel="Set to Inactive instead"
        onConfirm={() => {
          if (deleteTarget) handleUpdateStatus(deleteTarget.id, "Inactive" as Customer["status"]);
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      >
        <p>
          This account has {deleteTarget ? orderCount(deleteTarget) : 0} order
          {deleteTarget && orderCount(deleteTarget) === 1 ? "" : "s"}. Orders are kept as accounting records, so the
          account stays linked to them.
        </p>
        <p>You can set the customer to Inactive instead.</p>
      </ConfirmDialog>

      <ConfirmDialog
        open={!!deleteTarget && orderCount(deleteTarget) === 0}
        title={`Delete ${deleteTarget?.name ?? "this customer"}?`}
        tone="danger"
        confirmLabel="Delete account"
        busy={!!deleteTarget && deletingId === deleteTarget.id}
        error={deleteError}
        onConfirm={handleDeleteCustomer}
        onCancel={() => setDeleteTarget(null)}
      >
        <p>The customer account ({deleteTarget?.email}) is removed permanently. This cannot be undone.</p>
      </ConfirmDialog>
    </AdminShell>
  );
}
