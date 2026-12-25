"use client";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Copy, KeyRound, Loader2, RefreshCw, UserPlus, Wand2, Info, ShieldCheck } from "lucide-react";
import { AdminShell } from "@/components/admin/AdminShell";
import { PageTitle } from "@/components/admin/ui/PageHeader";
import { useAdminAuth } from "@/context/AdminAuthContext";
import { AdminToast, useAdminToast } from "@/components/admin/ui/AdminToast";
import { ConfirmDialog } from "@/components/admin/ui/ConfirmDialog";
import { Skeleton, StatusRow } from "@/components/ui/Feedback";
import type { AdminRole, Permission } from "@/lib/permissions";

interface AdminUserRow {
  id: string;
  name: string;
  email: string;
  role: AdminRole;
  status: "Active" | "Disabled";
  lastLoginAt?: string;
  createdAt?: string;
}
interface RoleInfo {
  id: AdminRole;
  label: string;
  permissions: Permission[];
}

const PERMISSION_LABEL: Record<Permission, string> = {
  "dashboard.view": "Dashboard",
  "orders.view": "View orders",
  "orders.manage": "Manage orders & payments",
  "customers.view": "View customers",
  "customers.manage": "Manage customers",
  "catalog.manage": "Catalogue",
  "inventory.manage": "Inventory",
  "coupons.manage": "Coupons",
  "content.manage": "Content & enquiries",
  "marketing.manage": "Subscribers & campaigns",
  "ai.generate": "AI generation",
  "ai.approve": "Approve AI output",
  "settings.manage": "Store settings",
  "users.manage": "Admin users & roles",
  "audit.view": "Audit log",
};

const MIN_PASSWORD = 10;

function generatePassword(length = 16): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%*?";
  const bytes = new Uint32Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}

function formatWhen(iso?: string): string {
  if (!iso) return "Never";
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
}

async function readJson(res: Response): Promise<any> {
  try {
    return await res.json();
  } catch {
    return {};
  }
}

const inputCls =
  "w-full min-h-[44px] px-3 text-sm rounded-xl border border-stone-200 bg-stone-50 focus:bg-white focus:outline-none focus:border-[#0284C7]";

/** Password input with Generate and Copy buttons. */
function PasswordField({ id, value, onChange, label }: { id: string; value: string; onChange: (v: string) => void; label: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };
  return (
    <div>
      <label htmlFor={id} className="block text-xs font-semibold text-stone-600 mb-1">
        {label}
      </label>
      <div className="flex gap-2">
        <input
          id={id}
          type="text"
          autoComplete="new-password"
          spellCheck={false}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={`${inputCls} font-mono`}
          aria-describedby={`${id}-hint`}
        />
        <button
          type="button"
          onClick={() => onChange(generatePassword())}
          className="shrink-0 inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-xl border border-stone-300 bg-white text-xs font-semibold"
        >
          <Wand2 className="w-3.5 h-3.5" aria-hidden="true" /> Generate
        </button>
        <button
          type="button"
          onClick={copy}
          disabled={!value}
          className="shrink-0 inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-xl border border-stone-300 bg-white text-xs font-semibold disabled:opacity-50"
        >
          <Copy className="w-3.5 h-3.5" aria-hidden="true" /> {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <p id={`${id}-hint`} className={`text-[11px] mt-1 ${value && value.length < MIN_PASSWORD ? "text-red-700" : "text-[#736C66]"}`}>
        At least {MIN_PASSWORD} characters ({value.length} entered). Share it privately; the admin can change it in Settings.
      </p>
    </div>
  );
}

function initials(name: string): string {
  const parts = name.replace(/\(.*?\)/g, "").trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] || "") + (parts[1]?.[0] || "")).toUpperCase() || "A";
}

export default function AdminUsersPage() {
  const { user: me } = useAdminAuth();
  const { toast, showToast, dismissToast } = useAdminToast();

  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [roles, setRoles] = useState<RoleInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [note, setNote] = useState("");

  // Create form
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<AdminRole>("order_staff");
  const [password, setPassword] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");

  // Row edits (role/status drafts)
  const [drafts, setDrafts] = useState<Record<string, { role: AdminRole; status: "Active" | "Disabled" }>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [confirmDisable, setConfirmDisable] = useState<AdminUserRow | null>(null);

  // Reset password
  const [resetFor, setResetFor] = useState<AdminUserRow | null>(null);
  const [resetPassword, setResetPassword] = useState("");
  const [resetBusy, setResetBusy] = useState(false);
  const [resetError, setResetError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const res = await fetch("/api/admin/users", { cache: "no-store" });
      const data = await readJson(res);
      if (!res.ok || !data.success) throw new Error(data.error || `Could not load admin users (HTTP ${res.status}).`);
      setUsers(data.users || []);
      setRoles(data.roles || []);
      setDrafts({});
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not load admin users.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const roleLabel = useCallback((r: AdminRole) => roles.find((x) => x.id === r)?.label || r, [roles]);
  const activeOwners = useMemo(() => users.filter((u) => u.role === "owner" && u.status === "Active").length, [users]);
  const isLastOwner = (u: AdminUserRow) => u.role === "owner" && u.status === "Active" && activeOwners <= 1;
  const selectedRole = roles.find((r) => r.id === role);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError("");
    if (!name.trim() || !email.trim()) return setCreateError("Enter a name and an email address.");
    if (password.length < MIN_PASSWORD) return setCreateError(`The initial password must be at least ${MIN_PASSWORD} characters.`);
    setCreating(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), email: email.trim(), role, password }),
      });
      const data = await readJson(res);
      if (!res.ok || !data.success) throw new Error(data.error || "Could not create the admin user.");
      setUsers((prev) => [...prev, data.user]);
      showToast(`${data.user.name} can now sign in as ${roleLabel(data.user.role)}.`);
      setName("");
      setEmail("");
      setPassword("");
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : "Could not create the admin user.");
    } finally {
      setCreating(false);
    }
  };

  const draftFor = (u: AdminUserRow) => drafts[u.id] || { role: u.role, status: u.status };
  const setDraft = (u: AdminUserRow, patch: Partial<{ role: AdminRole; status: "Active" | "Disabled" }>) =>
    setDrafts((prev) => ({ ...prev, [u.id]: { ...draftFor(u), ...patch } }));

  const save = async (u: AdminUserRow) => {
    const draft = draftFor(u);
    setSavingId(u.id);
    try {
      const res = await fetch("/api/admin/users", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: u.id, role: draft.role, status: draft.status }),
      });
      const data = await readJson(res);
      if (!res.ok || !data.success) throw new Error(data.error || "Could not update this admin.");
      setUsers((prev) => prev.map((x) => (x.id === u.id ? data.user : x)));
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[u.id];
        return next;
      });
      if (data.note) setNote(data.note);
      showToast(`${data.user.name} updated.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not update this admin.", "error");
    } finally {
      setSavingId(null);
      setConfirmDisable(null);
    }
  };

  const requestSave = (u: AdminUserRow) => {
    const draft = draftFor(u);
    if (draft.status === "Disabled" && u.status === "Active") setConfirmDisable(u);
    else save(u);
  };

  const doReset = async () => {
    if (!resetFor) return;
    setResetError("");
    if (resetPassword.length < MIN_PASSWORD) return setResetError(`The password must be at least ${MIN_PASSWORD} characters.`);
    setResetBusy(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reset_password", id: resetFor.id, password: resetPassword }),
      });
      const data = await readJson(res);
      if (!res.ok || !data.success) throw new Error(data.error || "Could not reset the password.");
      showToast(`Password updated for ${resetFor.name}.`);
      setResetFor(null);
      setResetPassword("");
    } catch (err) {
      setResetError(err instanceof Error ? err.message : "Could not reset the password.");
    } finally {
      setResetBusy(false);
    }
  };

  return (
    <AdminShell title="Admin users">
      <AdminToast toast={toast} onDismiss={dismissToast} />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 animate-enter">
        <PageTitle icon={ShieldCheck} eyebrow="Team" title="Admin users & roles" description={<>Who can sign in to the admin, and what each person can do.</>} />
        <button
          type="button"
          onClick={load}
          aria-label="Refresh admin users"
          className="w-11 h-11 flex items-center justify-center rounded-xl border border-stone-200 bg-white hover:bg-stone-50 text-stone-600"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin text-[#0284C7]" : ""}`} aria-hidden="true" />
        </button>
      </div>

      {note && (
        <StatusRow
          tone="info"
          className="mb-4"
          title="Saved"
          action={
            <button type="button" onClick={() => setNote("")} className="min-h-[36px] px-3 text-xs font-semibold underline">
              Dismiss
            </button>
          }
        >
          {note}
        </StatusRow>
      )}

      {loadError && (
        <StatusRow tone="error" className="mb-4" title="Admin users couldn't load">
          {loadError}
        </StatusRow>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        {/* User list */}
        <section className="xl:col-span-2 bg-white rounded-2xl border border-stone-100 shadow-xs overflow-hidden" aria-labelledby="users-h">
          <h2 id="users-h" className="px-4 pt-4 pb-2 text-sm font-bold text-[#0F2942]">
            Admins
          </h2>
          {loading && users.length === 0 ? (
            <div className="p-4 space-y-3" aria-hidden="true">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-y border-stone-100 bg-stone-50 text-left text-[11px] uppercase tracking-wider text-stone-500">
                    <th scope="col" className="px-4 py-2.5 font-semibold">Admin</th>
                    <th scope="col" className="px-4 py-2.5 font-semibold">Role</th>
                    <th scope="col" className="px-4 py-2.5 font-semibold">Status</th>
                    <th scope="col" className="px-4 py-2.5 font-semibold">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-50">
                  {users.map((u) => {
                    const draft = draftFor(u);
                    const dirty = draft.role !== u.role || draft.status !== u.status;
                    const locked = isLastOwner(u);
                    const isMe = me?.email?.toLowerCase() === u.email.toLowerCase();
                    return (
                      <tr key={u.id} className="align-top">
                        <td className="px-4 py-3.5 min-w-[240px]">
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              aria-hidden="true"
                              className={`w-9 h-9 shrink-0 rounded-full flex items-center justify-center text-xs font-bold ${
                                u.status === "Active" ? "bg-[#0F2942] text-[#E8D399]" : "bg-stone-100 text-[#736C66]"
                              }`}
                            >
                              {initials(u.name)}
                            </span>
                            <div className="min-w-0">
                              <p className="font-semibold text-[#0F2942] truncate">
                                {u.name} {isMe && <span className="text-[11px] text-[#736C66] font-normal">(you)</span>}
                              </p>
                              <p className="text-xs text-stone-500 truncate max-w-[220px]" title={u.email}>
                                {u.email}
                              </p>
                              <p className="text-[11px] text-[#736C66] mt-0.5 whitespace-nowrap">
                                {u.lastLoginAt ? <>Last sign-in {formatWhen(u.lastLoginAt)}</> : "Never signed in"}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <label className="sr-only" htmlFor={`role-${u.id}`}>
                            Role for {u.name}
                          </label>
                          <select
                            id={`role-${u.id}`}
                            value={draft.role}
                            disabled={locked || savingId === u.id}
                            onChange={(e) => setDraft(u, { role: e.target.value as AdminRole })}
                            className="min-h-[40px] px-2 text-sm rounded-lg border border-stone-200 bg-white disabled:bg-stone-50"
                          >
                            {roles.map((r) => (
                              <option key={r.id} value={r.id}>
                                {r.label}
                              </option>
                            ))}
                          </select>
                          {locked && <p className="text-[11px] text-[#736C66] mt-1 max-w-[180px]">The only active Owner can&apos;t be demoted or disabled.</p>}
                        </td>
                        <td className="px-4 py-3">
                          <label className="sr-only" htmlFor={`status-${u.id}`}>
                            Status for {u.name}
                          </label>
                          <select
                            id={`status-${u.id}`}
                            value={draft.status}
                            disabled={locked || savingId === u.id}
                            onChange={(e) => setDraft(u, { status: e.target.value as "Active" | "Disabled" })}
                            className="min-h-[40px] px-2 text-sm rounded-lg border border-stone-200 bg-white disabled:bg-stone-50"
                          >
                            <option value="Active">Active</option>
                            <option value="Disabled">Disabled</option>
                          </select>
                          {dirty && <p className="text-[11px] font-semibold text-[#86660F] mt-1">Unsaved change</p>}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            {(dirty || savingId === u.id) && (
                              <button
                                type="button"
                                onClick={() => requestSave(u)}
                                disabled={savingId === u.id}
                                className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-semibold disabled:opacity-60 animate-enter-scale transition-colors duration-fast"
                              >
                                {savingId === u.id && <Loader2 className="w-3.5 h-3.5 animate-spin motion-status" aria-hidden="true" />}
                                Save changes
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setResetFor(u);
                                setResetPassword("");
                                setResetError("");
                              }}
                              className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 rounded-lg text-stone-600 hover:bg-stone-100 text-xs font-semibold whitespace-nowrap transition-colors duration-fast"
                            >
                              <KeyRound className="w-3.5 h-3.5" aria-hidden="true" /> Reset password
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
          <p className="px-4 py-3 text-[11px] text-stone-500 flex items-start gap-1.5 border-t border-stone-100">
            <Info className="w-3.5 h-3.5 shrink-0 mt-px" aria-hidden="true" />
            Role and status changes take effect at that admin&apos;s next sign-in (sessions last up to 12 hours).
          </p>
        </section>

        {/* Create user */}
        <section className="bg-white rounded-2xl border border-stone-100 shadow-xs p-4" aria-labelledby="create-h">
          <h2 id="create-h" className="text-sm font-bold text-[#0F2942] mb-3 flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-[#0284C7]" aria-hidden="true" /> Add an admin
          </h2>
          <form onSubmit={create} className="space-y-3" noValidate>
            {createError && (
              <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                {createError}
              </p>
            )}
            <div>
              <label htmlFor="new-name" className="block text-xs font-semibold text-stone-600 mb-1">
                Name
              </label>
              <input id="new-name" value={name} onChange={(e) => setName(e.target.value)} className={inputCls} autoComplete="off" />
            </div>
            <div>
              <label htmlFor="new-email" className="block text-xs font-semibold text-stone-600 mb-1">
                Email
              </label>
              <input id="new-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} autoComplete="off" />
            </div>
            <div>
              <label htmlFor="new-role" className="block text-xs font-semibold text-stone-600 mb-1">
                Role
              </label>
              <select id="new-role" value={role} onChange={(e) => setRole(e.target.value as AdminRole)} className={inputCls}>
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label}
                  </option>
                ))}
              </select>
              {selectedRole && (
                <div className="mt-2 rounded-xl bg-stone-50 border border-stone-100 p-2.5">
                  <p className="text-[11px] font-semibold text-stone-600 mb-1">{selectedRole.label} can:</p>
                  <ul className="flex flex-wrap gap-1">
                    {selectedRole.permissions.map((p) => (
                      <li key={p} className="text-[10.5px] px-1.5 py-0.5 rounded bg-white border border-stone-200 text-stone-700">
                        {PERMISSION_LABEL[p] || p}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
            <PasswordField id="new-password" label="Initial password" value={password} onChange={setPassword} />
            <button
              type="submit"
              disabled={creating}
              className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] rounded-xl bg-[#0284C7] text-white text-sm font-semibold hover:bg-[#0369A1] disabled:opacity-60"
            >
              {creating && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
              Create admin
            </button>
          </form>
        </section>
      </div>

      {/* Role reference */}
      {roles.length > 0 && (
        <section className="mt-5 bg-white rounded-2xl border border-stone-100 shadow-xs p-4" aria-labelledby="roles-h">
          <h2 id="roles-h" className="text-sm font-bold text-[#0F2942] mb-3">
            What each role can do
          </h2>
          <dl className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {roles.map((r) => (
              <div key={r.id} className="rounded-xl border border-stone-100 bg-stone-50 p-3">
                <dt className="text-xs font-bold text-[#0F2942]">{r.label}</dt>
                <dd className="text-[11px] text-stone-600 mt-1">{r.permissions.map((p) => PERMISSION_LABEL[p] || p).join(" · ")}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      <ConfirmDialog
        open={!!confirmDisable}
        title={`Disable ${confirmDisable?.name ?? "this admin"}?`}
        tone="danger"
        confirmLabel="Disable"
        busy={!!confirmDisable && savingId === confirmDisable.id}
        onConfirm={() => confirmDisable && save(confirmDisable)}
        onCancel={() => setConfirmDisable(null)}
      >
        <p>They will not be able to sign in again. A session that is already open stays valid until it expires (up to 12 hours).</p>
      </ConfirmDialog>

      <ConfirmDialog
        open={!!resetFor}
        title={`Reset password for ${resetFor?.name ?? ""}`}
        confirmLabel="Set password"
        busy={resetBusy}
        error={resetError}
        confirmDisabled={resetPassword.length < MIN_PASSWORD}
        onConfirm={doReset}
        onCancel={() => setResetFor(null)}
      >
        <PasswordField id="reset-password" label="New password" value={resetPassword} onChange={setResetPassword} />
      </ConfirmDialog>
    </AdminShell>
  );
}
