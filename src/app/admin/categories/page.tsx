"use client";
import React, { useState, useEffect } from "react";
import { AdminShell } from "@/components/admin/AdminShell";
import Link from "next/link";
import {
  Plus,
  Edit2,
  Trash2,
  Eye,
  Search,
  Loader2,
  RefreshCw,
  X,
  Save,
  Upload,
  ExternalLink,
  Globe,
  EyeOff,
  ArrowUp,
  ArrowDown,
  FolderTree,
  Lock,
} from "lucide-react";
import { Category } from "@/types";
import { flattenCategoryTree } from "@/lib/category-tree";
import { ConfirmDialog } from "../products/_components/ConfirmDialog";
import { AdminToast, useAdminToast } from "../products/_components/AdminToast";

export default function AdminCategoriesPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All Status");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string } | null>(null);
  const { toast, show: notify, dismiss: dismissToast } = useAdminToast();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [categoryForm, setCategoryForm] = useState({
    name: "",
    slug: "",
    image: "/images/buddy/prod-bouquet.png",
    bannerImage: "/images/buddy/prod-bouquet.png",
    description: "",
    nameTa: "",
    descriptionTa: "",
    status: "Published" as "Published" | "Unpublished" | "Archived",
    parentId: "" as string,
    collectionLabel: "",
    displayOrder: 0,
    menuVisible: true,
    seoTitle: "",
    seoDescription: "",
  });
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [previewCategory, setPreviewCategory] = useState<Category | null>(null);

  const fetchCategories = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/categories");
      const data = await res.json();
      if (data.success && Array.isArray(data.categories)) {
        setCategories(data.categories);
      }
    } catch (err) {
      console.error("Failed to load categories:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCategories();
  }, []);

  const showToast = (msg: string, tone: "success" | "error" | "info" = "success") => notify(msg, tone);

  const handleOpenAdd = () => {
    setEditingCategory(null);
    setCategoryForm({
      name: "",
      slug: "",
      image: "/images/buddy/prod-bouquet.png",
      bannerImage: "/images/buddy/prod-bouquet.png",
      description: "",
      nameTa: "",
      descriptionTa: "",
      status: "Published",
      parentId: "",
      collectionLabel: "",
      displayOrder: categories.length + 1,
      menuVisible: true,
      seoTitle: "",
      seoDescription: "",
    });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (c: Category) => {
    setEditingCategory(c);
    setCategoryForm({
      name: c.name,
      slug: c.slug,
      image: c.image || "/images/buddy/prod-bouquet.png",
      bannerImage: c.bannerImage || c.image || "/images/buddy/prod-bouquet.png",
      description: c.description || "",
      nameTa: c.nameTa || "",
      descriptionTa: c.descriptionTa || "",
      status:
        c.status === "Unpublished"
          ? "Unpublished"
          : c.status === "Archived"
          ? "Archived"
          : "Published",
      parentId: c.parentId || "",
      collectionLabel: c.collectionLabel || "",
      displayOrder: c.displayOrder ?? 0,
      menuVisible: c.menuVisible !== false,
      seoTitle: c.seoTitle || "",
      seoDescription: c.seoDescription || "",
    });
    setIsModalOpen(true);
  };

  const handleNameChange = (val: string) => {
    const slug = val
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    setCategoryForm((prev) => ({
      ...prev,
      name: val,
      slug: !editingCategory || prev.slug === "" ? slug : prev.slug,
    }));
  };

  const handleImageUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    field: "image" | "bannerImage"
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImage(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("bucket", "category-images");
      const res = await fetch("/api/upload", { method: "POST", body: formData });
      const data = await res.json();
      if (data.success && data.url) {
        setCategoryForm((prev) => ({ ...prev, [field]: data.url }));
      } else {
        showToast("Upload failed: " + (data.error || "Unknown error"), "error");
      }
    } finally {
      setUploadingImage(false);
      e.target.value = "";
    }
  };

  const handleSaveCategory = async () => {
    if (!categoryForm.name.trim()) {
      showToast("Please enter a category name.", "error");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        ...(editingCategory ? { id: editingCategory.id } : {}),
        ...categoryForm,
        parentId: categoryForm.parentId || null,
      };
      const res = await fetch("/api/categories", {
        method: editingCategory ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Failed to save");
      await fetchCategories();
      setIsModalOpen(false);
      showToast(`"${data.category.name}" saved successfully!`);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to save category", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (c: Category) => {
    const nextStatus = c.status === "Published" ? "Unpublished" : "Published";
    const res = await fetch("/api/categories", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: c.id, status: nextStatus }),
    });
    if (res.ok) {
      await fetchCategories();
      showToast(`"${c.name}" marked ${nextStatus}.`);
    } else {
      const data = await res.json().catch(() => ({}));
      showToast(data.error || `Could not change the status of "${c.name}".`, "error");
    }
  };

  // Reorder within the same level: a main category moves among main categories, a sub-category among the
  // sub-categories of its own main category.
  const siblingsOf = (c: Category) =>
    categories
      .filter((x) => (x.parentId || null) === (c.parentId || null))
      .sort((x, y) => (x.displayOrder ?? 0) - (y.displayOrder ?? 0) || x.name.localeCompare(y.name));

  const handleMoveOrder = async (c: Category, direction: -1 | 1) => {
    const group = siblingsOf(c);
    const index = group.findIndex((x) => x.id === c.id);
    const targetIdx = index + direction;
    if (index < 0 || targetIdx < 0 || targetIdx >= group.length) return;
    const reordered = [...group];
    [reordered[index], reordered[targetIdx]] = [reordered[targetIdx], reordered[index]];

    // Re-number the whole level so equal/missing order values can never leave the swap as a no-op
    await Promise.all(
      reordered.map((x, i) =>
        fetch("/api/categories", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: x.id, displayOrder: i + 1 }),
        }),
      ),
    );
    await fetchCategories();
    showToast("Category order updated.");
  };

  const handleDeleteCategory = async (id: string, name: string) => {
    setDeletingId(id);
    try {
      const res = await fetch(`/api/categories?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setCategories((prev) => prev.filter((c) => c.id !== id));
        showToast(`"${name}" deleted.`);
      } else {
        showToast(data.error || "Cannot delete category.", "error");
      }
    } catch {
      showToast("Could not delete the category. Check your connection and try again.", "error");
    } finally {
      setDeletingId(null);
      setDeleteTarget(null);
    }
  };

  const filtered = categories.filter((c) => {
    const matchesSearch =
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      c.slug.toLowerCase().includes(search.toLowerCase());
    const currentStatus = c.status || "Published";
    const matchesStatus = statusFilter === "All Status" || currentStatus === statusFilter;
    return matchesSearch && matchesStatus;
  });

  // Main categories first, each followed by its own sub-categories (indented)
  const rows = flattenCategoryTree(filtered);

  const parentOptions = categories.filter((c) => !c.parentId && c.id !== editingCategory?.id);

  return (
    <AdminShell title="Categories">
      <AdminToast toast={toast} onDismiss={dismissToast} />
      <ConfirmDialog
        open={deleteTarget !== null}
        tone="danger"
        title={`Delete category "${deleteTarget?.name ?? ""}"?`}
        description="The category is removed from the shop menu and its category page. This cannot be undone."
        confirmLabel="Delete category"
        busy={Boolean(deleteTarget && deletingId === deleteTarget.id)}
        onConfirm={() => deleteTarget && handleDeleteCategory(deleteTarget.id, deleteTarget.name)}
        onCancel={() => setDeleteTarget(null)}
      />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
        <div>
          <h1 className="text-xl font-bold text-[#0F2942]">Categories &amp; Subcollections</h1>
          <p className="text-sm text-[#66584E]">
            Manage parent categories, subcategories, display order, banners, and SEO dynamically.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={fetchCategories}
            title="Refresh"
            className="p-2.5 rounded-xl border border-[#CFE7FA] bg-white hover:bg-[#F4FAFF] text-[#66584E] cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin text-[#0284C7]" : ""}`} />
          </button>
          <button
            onClick={handleOpenAdd}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-semibold shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Add Category
          </button>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-3 mb-4">
        <div className="relative flex-1 max-w-xs">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#66584E]" />
          <input
            type="text"
            placeholder="Search categories..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 text-sm rounded-lg border border-[#CFE7FA] bg-white focus:outline-none focus:border-[#0284C7]"
          />
        </div>
        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-sm rounded-lg border border-[#CFE7FA] bg-white text-[#66584E]"
        >
          <option>All Status</option>
          <option>Published</option>
          <option>Unpublished</option>
          <option>Archived</option>
        </select>
      </div>

      <div className="bg-white rounded-2xl border border-[#CFE7FA] shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-[#66584E] flex flex-col items-center gap-2">
            <Loader2 className="w-6 h-6 animate-spin text-[#0284C7]" />
            <span className="text-sm">Loading categories...</span>
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center text-[#66584E]">
            <FolderTree className="w-10 h-10 text-[#38BDF8] mx-auto mb-2" />
            <p className="font-semibold text-[#0F2942]">No categories found</p>
          </div>
        ) : (
          <>
            {/* Mobile Card View */}
            <div className="md:hidden divide-y divide-[#E8F4FD]">
              {rows.map((c) => {
                const status = c.status || "Published";
                const parent = c.parentId ? categories.find((p) => p.id === c.parentId) : null;
                return (
                  <div key={c.id} className={`p-4 space-y-3 ${c.depth === 1 ? "bg-[#FDFCF8]" : ""}`}>
                    <div className="flex items-start gap-3">
                      {c.image?.startsWith("atelier:") ? (
                        <div className="w-12 h-12 rounded-xl bg-[#0F2942] border border-[#38BDF8]/40 flex items-center justify-center text-[#E8D399] shrink-0">
                          <FolderTree className="w-5 h-5" />
                        </div>
                      ) : (
                        <img
                          src={c.image || "/images/buddy/prod-bouquet.png"}
                          alt={c.name}
                          className="w-12 h-12 rounded-xl object-cover border border-[#CFE7FA] shrink-0"
                        />
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <p className="font-bold text-sm text-[#0F2942] truncate">{c.name}</p>
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(c)}
                            className={`shrink-0 text-[11px] px-2.5 py-0.5 rounded-full font-semibold ${
                              status === "Published"
                                ? "bg-emerald-100 text-emerald-800 border border-emerald-200"
                                : "bg-amber-100 text-amber-800 border border-amber-200"
                            }`}
                          >
                            {status}
                          </button>
                        </div>
                        <p className="text-[11px] font-mono text-[#66584E]">/{c.slug}</p>
                        <div className="flex items-center gap-2 mt-1 text-xs text-[#66584E]">
                          <span>{parent ? `Sub of ${parent.name}` : "Main category"}</span>
                          <span>·</span>
                          <span className="font-semibold text-[#0F2942]">{c.itemCount || 0} products</span>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-5 gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => handleMoveOrder(c, -1)}
                        disabled={siblingsOf(c)[0]?.id === c.id}
                        className="min-h-[38px] rounded-xl bg-[#F4FAFF] border border-[#CFE7FA] text-[#0F2942] flex items-center justify-center disabled:opacity-30"
                        title="Move Up"
                      >
                        <ArrowUp className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMoveOrder(c, 1)}
                        disabled={siblingsOf(c).at(-1)?.id === c.id}
                        className="min-h-[38px] rounded-xl bg-[#F4FAFF] border border-[#CFE7FA] text-[#0F2942] flex items-center justify-center disabled:opacity-30"
                        title="Move Down"
                      >
                        <ArrowDown className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewCategory(c)}
                        className="min-h-[38px] rounded-xl bg-[#E0F2FE] text-[#0F2942] text-xs font-semibold flex items-center justify-center gap-1"
                        title="Preview"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(c)}
                        className="min-h-[38px] rounded-xl bg-[#0284C7] text-white text-xs font-semibold flex items-center justify-center gap-1"
                        title="Edit"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget({ id: c.id, name: c.name })}
                        disabled={deletingId === c.id}
                        className="min-h-[38px] rounded-xl bg-red-50 text-red-600 text-xs font-semibold flex items-center justify-center gap-1 disabled:opacity-50"
                        title="Delete"
                      >
                        {deletingId === c.id ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Trash2 className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table View */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#E8F4FD] bg-[#F4FAFF] text-xs text-[#66584E] uppercase">
                  <th className="text-left px-4 py-3">Order</th>
                  <th className="text-left px-4 py-3">Category</th>
                  <th className="text-left px-4 py-3">Hierarchy</th>
                  <th className="text-right px-4 py-3">Products</th>
                  <th className="text-left px-4 py-3">Status</th>
                  <th className="text-center px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8F4FD]">
                {rows.map((c) => {
                  const status = c.status || "Published";
                  const parent = c.parentId
                    ? categories.find((p) => p.id === c.parentId)
                    : null;
                  return (
                    <tr key={c.id} className={`hover:bg-[#F4FAFF]/70 ${c.depth === 1 ? "bg-[#FDFCF8]" : ""}`}>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleMoveOrder(c, -1)}
                            disabled={siblingsOf(c)[0]?.id === c.id}
                            className="p-1 rounded hover:bg-[#E8F4FD] disabled:opacity-30 cursor-pointer"
                            title="Move Up"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMoveOrder(c, 1)}
                            disabled={siblingsOf(c).at(-1)?.id === c.id}
                            className="p-1 rounded hover:bg-[#E8F4FD] disabled:opacity-30 cursor-pointer"
                            title="Move Down"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className={`flex items-center gap-3 ${c.depth === 1 ? "pl-8 border-l-2 border-[#CFE7FA] ml-2" : ""}`}>
                          {c.image?.startsWith("atelier:") ? (
                            <div className="w-10 h-10 rounded-lg bg-[#0F2942] border border-[#38BDF8]/40 flex items-center justify-center text-[#E8D399] shrink-0">
                              <FolderTree className="w-4 h-4" />
                            </div>
                          ) : (
                            <img
                              src={c.image || "/images/buddy/prod-bouquet.png"}
                              alt={c.name}
                              className="w-10 h-10 rounded-lg object-cover border border-[#CFE7FA]"
                            />
                          )}
                          <div>
                            <p className={c.depth === 1 ? "font-medium text-[#0F2942]" : "font-bold text-[#0F2942]"}>{c.name}</p>
                            <p className="text-[11px] font-mono text-[#66584E]">/{c.slug}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-[#66584E]">
                        {parent ? (
                          <span className="px-2 py-0.5 rounded bg-[#F0F9FF] border border-[#38BDF8]/30 text-[#86660F] font-semibold">
                            Sub of {parent.name}
                          </span>
                        ) : (
                          <span className="font-semibold text-[#0F2942]">Main category</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <span className="font-semibold text-[#0F2942] bg-[#F4FAFF] border border-[#CFE7FA] px-2 py-0.5 rounded-md text-xs">
                          {c.itemCount || 0}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <button
                          onClick={() => handleToggleStatus(c)}
                          className={`text-xs px-2.5 py-1 rounded-full font-semibold cursor-pointer ${
                            status === "Published"
                              ? "bg-emerald-100 text-emerald-800 border border-emerald-200"
                              : "bg-amber-100 text-amber-800 border border-amber-200"
                          }`}
                        >
                          {status}
                        </button>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            onClick={() => setPreviewCategory(c)}
                            className="p-1.5 rounded-lg hover:bg-[#F4FAFF] text-[#66584E] cursor-pointer"
                            title="Preview"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleOpenEdit(c)}
                            className="p-1.5 rounded-lg hover:bg-[#E0F2FE] text-[#66584E] hover:text-[#0284C7] cursor-pointer"
                            title="Edit"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => setDeleteTarget({ id: c.id, name: c.name })}
                            disabled={deletingId === c.id}
                            className="p-1.5 rounded-lg hover:bg-red-50 text-[#66584E] hover:text-red-600 cursor-pointer"
                            title="Delete"
                          >
                            {deletingId === c.id ? (
                              <Loader2 className="w-4 h-4 animate-spin text-red-500" />
                            ) : (
                              <Trash2 className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </div>
          </>
        )}
      </div>

      {/* Add / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-xl w-full overflow-hidden shadow-2xl border border-[#CFE7FA] flex flex-col max-h-[92vh]">
            <div className="px-6 py-4 border-b border-[#CFE7FA] flex items-center justify-between bg-[#F4FAFF]">
              <h3 className="font-bold text-[#0F2942]">
                {editingCategory ? "Edit Category" : "Add New Category"}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-xl hover:bg-[#CFE7FA]/40 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[#0F2942] mb-1">
                    Category Name *
                  </label>
                  <input
                    type="text"
                    value={categoryForm.name}
                    onChange={(e) => handleNameChange(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm rounded-xl border border-[#CFE7FA] bg-[#F4FAFF]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#0F2942] mb-1">
                    Slug
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      value={categoryForm.slug}
                      onChange={(e) => setCategoryForm({ ...categoryForm, slug: e.target.value })}
                      className="w-full pl-8 pr-3 py-2 text-sm rounded-xl border border-[#CFE7FA] bg-[#F4FAFF] font-mono"
                    />
                    <Lock className="w-3.5 h-3.5 text-[#66584E] absolute left-2.5 top-1/2 -translate-y-1/2" />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[#0F2942] mb-1">
                    Parent Category (Optional)
                  </label>
                  <select
                    value={categoryForm.parentId}
                    onChange={(e) => setCategoryForm({ ...categoryForm, parentId: e.target.value })}
                    className="w-full px-3.5 py-2 text-sm rounded-xl border border-[#CFE7FA] bg-[#F4FAFF]"
                  >
                    <option value="">None (Top-Level Category)</option>
                    {parentOptions.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#0F2942] mb-1">
                    Display Order
                  </label>
                  <input
                    type="number"
                    value={categoryForm.displayOrder}
                    onChange={(e) =>
                      setCategoryForm({ ...categoryForm, displayOrder: Number(e.target.value) })
                    }
                    className="w-full px-3.5 py-2 text-sm rounded-xl border border-[#CFE7FA] bg-[#F4FAFF]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#0F2942] mb-1">
                  Category Image &amp; Banner
                </label>
                <div className="flex items-center gap-4">
                  <img
                    src={categoryForm.image}
                    alt="Preview"
                    className="w-16 h-16 rounded-xl object-cover border border-[#CFE7FA]"
                  />
                  <div className="flex-1 space-y-2">
                    <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-[#CFE7FA] text-xs font-semibold cursor-pointer hover:bg-[#F4FAFF]">
                      <Upload className="w-3.5 h-3.5 text-[#0284C7]" />
                      <span>{uploadingImage ? "Uploading..." : "Upload Card Image"}</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handleImageUpload(e, "image")}
                        className="hidden"
                      />
                    </label>
                    <label className="ml-2 inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-[#CFE7FA] text-xs font-semibold cursor-pointer hover:bg-[#F4FAFF]">
                      <Upload className="w-3.5 h-3.5 text-[#86660F]" />
                      <span>Upload Banner</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handleImageUpload(e, "bannerImage")}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#0F2942] mb-1">Description</label>
                <textarea
                  rows={2}
                  value={categoryForm.description}
                  onChange={(e) => setCategoryForm({ ...categoryForm, description: e.target.value })}
                  className="w-full px-3.5 py-2 text-xs rounded-xl border border-[#CFE7FA] bg-[#F4FAFF] resize-none"
                />
              </div>

              <div className="rounded-xl border border-[#CFE7FA] p-3 space-y-3">
                <p className="text-xs text-[#66584E]">Optional. Shown to shoppers who choose Tamil. Leave blank to show the English text.</p>
                <div>
                  <label htmlFor="category-name-ta" className="block text-xs font-bold text-[#0F2942] mb-1">Tamil name</label>
                  <input
                    id="category-name-ta"
                    type="text"
                    lang="ta"
                    value={categoryForm.nameTa}
                    onChange={(e) => setCategoryForm({ ...categoryForm, nameTa: e.target.value })}
                    placeholder="Category name in Tamil (optional)"
                    className="w-full px-3.5 py-2 text-xs rounded-xl border border-[#CFE7FA] bg-[#F4FAFF]"
                  />
                </div>
                <div>
                  <label htmlFor="category-description-ta" className="block text-xs font-bold text-[#0F2942] mb-1">Tamil description</label>
                  <textarea
                    id="category-description-ta"
                    lang="ta"
                    rows={2}
                    value={categoryForm.descriptionTa}
                    onChange={(e) => setCategoryForm({ ...categoryForm, descriptionTa: e.target.value })}
                    placeholder="Category description in Tamil (optional)"
                    className="w-full px-3.5 py-2 text-xs rounded-xl border border-[#CFE7FA] bg-[#F4FAFF] resize-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[#0F2942] mb-1">SEO Title</label>
                  <input
                    type="text"
                    value={categoryForm.seoTitle}
                    onChange={(e) => setCategoryForm({ ...categoryForm, seoTitle: e.target.value })}
                    className="w-full px-3.5 py-2 text-xs rounded-xl border border-[#CFE7FA] bg-[#F4FAFF]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#0F2942] mb-1">
                    SEO Description
                  </label>
                  <input
                    type="text"
                    value={categoryForm.seoDescription}
                    onChange={(e) =>
                      setCategoryForm({ ...categoryForm, seoDescription: e.target.value })
                    }
                    className="w-full px-3.5 py-2 text-xs rounded-xl border border-[#CFE7FA] bg-[#F4FAFF]"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#0F2942] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={categoryForm.menuVisible}
                    onChange={(e) =>
                      setCategoryForm({ ...categoryForm, menuVisible: e.target.checked })
                    }
                  />
                  <span>Show in Shop Mega-Menu</span>
                </label>

                <div className="flex gap-1 bg-[#F4FAFF] p-1 rounded-xl border border-[#CFE7FA]">
                  {(["Published", "Unpublished", "Archived"] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setCategoryForm({ ...categoryForm, status: st })}
                      className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                        categoryForm.status === st
                          ? "bg-[#0284C7] text-white"
                          : "text-[#66584E]"
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="px-6 py-4 bg-[#F4FAFF] border-t border-[#CFE7FA] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-[#CFE7FA] text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveCategory}
                disabled={saving || uploadingImage}
                className="px-5 py-2 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? "Saving..." : "Save Category"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Preview Modal */}
      {previewCategory && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full overflow-hidden shadow-2xl border border-[#CFE7FA]">
            <div className="relative h-44 bg-[#F4FAFF]">
              <img
                src={previewCategory.bannerImage || previewCategory.image}
                alt={previewCategory.name}
                className="w-full h-full object-cover"
              />
              <button
                onClick={() => setPreviewCategory(null)}
                className="absolute top-3 right-3 p-1.5 rounded-full bg-black/50 text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-2">
              <h2 className="text-xl font-bold text-[#0F2942]">{previewCategory.name}</h2>
              <p className="text-xs font-mono text-[#66584E]">/category/{previewCategory.slug}</p>
              <p className="text-xs text-[#66584E]">{previewCategory.description}</p>
            </div>
            <div className="px-6 py-3 bg-[#F4FAFF] border-t border-[#CFE7FA] flex justify-between items-center">
              <Link
                href={`/category/${previewCategory.slug}`}
                target="_blank"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#0284C7]"
              >
                <ExternalLink className="w-3.5 h-3.5" /> View Live
              </Link>
              <button
                onClick={() => setPreviewCategory(null)}
                className="px-4 py-1.5 rounded-xl bg-[#0F2942] text-white text-xs font-bold cursor-pointer"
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
