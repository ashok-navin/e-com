"use client";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw, ScrollText, Search } from "lucide-react";
import { AdminShell } from "@/components/admin/AdminShell";
import { PageTitle } from "@/components/admin/ui/PageHeader";
import { Skeleton, StatusRow } from "@/components/ui/Feedback";
import { ROLE_LABEL, normalizeRole } from "@/lib/permissions";

interface AuditEntry {
  id: number;
  actorEmail: string;
  actorRole: string | null;
  action: string;
  target: string;
  details: unknown;
  ip: string | null;
  createdAt: string;
}

const LIMIT = 500;

function formatWhen(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", second: "2-digit" });
}

function roleName(raw: string | null): string {
  return raw ? ROLE_LABEL[normalizeRole(raw)] : "—";
}

export default function AdminAuditPage() {
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/audit?limit=${LIMIT}`, { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.error || `Could not load the audit log (HTTP ${res.status}).`);
      setEntries(Array.isArray(data.entries) ? data.entries : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load the audit log.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const shown = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter((e) =>
      [e.actorEmail, roleName(e.actorRole), e.action, e.target, e.ip || ""].some((v) => v.toLowerCase().includes(q))
    );
  }, [entries, filter]);

  return (
    <AdminShell title="Audit log">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 animate-enter">
        <PageTitle icon={ScrollText} eyebrow="Security" title="Audit log" description={<>Recent admin sign-ins and changes, newest first (up to {LIMIT}).</>} />
        <button
          type="button"
          onClick={load}
          aria-label="Refresh audit log"
          className="w-11 h-11 flex items-center justify-center rounded-xl border border-stone-200 bg-white hover:bg-stone-50 text-stone-600"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin text-[#0284C7]" : ""}`} aria-hidden="true" />
        </button>
      </div>

      <div className="max-w-sm mb-4">
        <label htmlFor="audit-filter" className="block text-xs font-semibold text-stone-600 mb-1">
          Filter
        </label>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#736C66]" aria-hidden="true" />
          <input
            id="audit-filter"
            type="search"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Admin, action, target or IP"
            className="w-full min-h-[44px] pl-9 pr-3 text-sm rounded-xl border border-stone-200 bg-white focus:outline-none focus:border-[#0284C7]"
          />
        </div>
      </div>

      {error && (
        <StatusRow tone="error" className="mb-4" title="The audit log couldn't load">
          {error}
        </StatusRow>
      )}

      <div className="bg-white rounded-2xl border border-stone-100 shadow-xs overflow-hidden">
        {loading && entries.length === 0 ? (
          <div className="p-4 space-y-3" aria-hidden="true">
            {[0, 1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-9 w-full" />
            ))}
          </div>
        ) : !error && entries.length === 0 ? (
          <div className="p-12 text-center">
            <ScrollText className="w-10 h-10 text-stone-300 mx-auto mb-2" aria-hidden="true" />
            <p className="font-semibold text-stone-700">No audit entries yet</p>
            <p className="text-xs text-stone-500 mt-1 max-w-sm mx-auto">
              Audit entries are recorded in database mode. Without a database, admin actions are written to the server log only.
            </p>
          </div>
        ) : shown.length === 0 ? (
          <p className="p-8 text-center text-sm text-stone-500" role="status">
            No entries match “{filter}”.
          </p>
        ) : (
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Audit log table (scrolls sideways on small screens)">
            <table className="w-full text-sm">
              <caption className="sr-only">Admin actions</caption>
              <thead>
                <tr className="border-b border-stone-100 bg-stone-50 text-left text-[11px] uppercase tracking-wider text-stone-500">
                  <th scope="col" className="px-4 py-2.5 font-semibold">Time</th>
                  <th scope="col" className="px-4 py-2.5 font-semibold">Admin</th>
                  <th scope="col" className="px-4 py-2.5 font-semibold">Role</th>
                  <th scope="col" className="px-4 py-2.5 font-semibold">Action</th>
                  <th scope="col" className="px-4 py-2.5 font-semibold">Target</th>
                  <th scope="col" className="px-4 py-2.5 font-semibold">IP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-50">
                {shown.map((e) => (
                  <tr key={e.id}>
                    <td className="px-4 py-2.5 text-xs text-stone-500 whitespace-nowrap">
                      <time dateTime={e.createdAt}>{formatWhen(e.createdAt)}</time>
                    </td>
                    <td className="px-4 py-2.5 text-xs break-all">{e.actorEmail}</td>
                    <td className="px-4 py-2.5 text-xs whitespace-nowrap">{roleName(e.actorRole)}</td>
                    <td className="px-4 py-2.5">
                      <span className="font-mono text-[11px] font-semibold px-1.5 py-0.5 rounded bg-stone-100 text-stone-700">{e.action}</span>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[11px] text-stone-700 break-all">{e.target}</td>
                    <td className="px-4 py-2.5 font-mono text-[11px] text-stone-500 whitespace-nowrap">{e.ip || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AdminShell>
  );
}
