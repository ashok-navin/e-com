"use client";

import React, { useState, useEffect } from "react";
import { AdminShell } from "@/components/admin/AdminShell";
import { StaticPage } from "@/types";
import { Save, CheckCircle, Loader2, Plus, Trash2, FileText } from "lucide-react";

export default function AdminPagesManager() {
  const [pages, setPages] = useState<StaticPage[]>([]);
  const [activeSlug, setActiveSlug] = useState("faq");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState("");

  useEffect(() => {
    fetch("/api/pages")
      .then((r) => r.json())
      .then((d) => {
        if (d.success && Array.isArray(d.pages)) {
          setPages(d.pages);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const current = pages.find((p) => p.slug === activeSlug);

  const updateCurrent = (patch: Partial<StaticPage>) => {
    setPages((prev) =>
      prev.map((p) => (p.slug === activeSlug ? { ...p, ...patch } : p))
    );
  };

  const handleSave = async () => {
    if (!current) return;
    setSaving(true);
    try {
      const res = await fetch("/api/pages", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(current),
      });
      const data = await res.json();
      if (data.success) {
        setToast(`"${current.title}" saved!`);
        setTimeout(() => setToast(""), 3000);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminShell title="Pages & Policies">
      {toast && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#0F2942] text-white px-5 py-3 rounded-2xl shadow-xl flex items-center gap-2 text-sm border border-[#38BDF8]/40">
          <CheckCircle className="w-4 h-4 text-[#38BDF8]" />
          <span>{toast}</span>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
        <div>
          <h1 className="text-xl font-bold text-[#0F2942]">Pages &amp; Policies CMS</h1>
          <p className="text-sm text-[#66584E]">
            Edit FAQ, Terms &amp; Conditions, Privacy Policy, and Shipping &amp; Returns without code.
          </p>
        </div>
        {current && (
          <button
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>Save Page</span>
          </button>
        )}
      </div>

      {/* Page Selector Tabs */}
      <div className="flex flex-wrap gap-2 mb-6">
        {pages.map((p) => (
          <button
            key={p.slug}
            onClick={() => setActiveSlug(p.slug)}
            className={`px-4 py-2 rounded-xl text-xs font-bold border cursor-pointer transition-colors flex items-center gap-1.5 ${
              activeSlug === p.slug
                ? "bg-[#0F2942] text-white border-[#0F2942]"
                : "bg-white text-[#66584E] border-[#CFE7FA] hover:border-[#38BDF8]"
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>{p.title}</span>
          </button>
        ))}
      </div>

      {loading ? (
        <div className="bg-white rounded-2xl border border-[#CFE7FA] p-12 text-center">
          <Loader2 className="w-6 h-6 animate-spin text-[#0284C7] mx-auto" />
        </div>
      ) : current ? (
        <div className="bg-white rounded-2xl border border-[#CFE7FA] p-6 space-y-5 shadow-sm">
          <div>
            <label htmlFor="pg-field-1" className="block text-xs font-bold text-[#0F2942] mb-1">Page Title</label>
            <input id="pg-field-1"
              type="text"
              value={current.title}
              onChange={(e) => updateCurrent({ title: e.target.value })}
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#CFE7FA] bg-[#F4FAFF]"
            />
          </div>

          <div>
            <label htmlFor="pg-field-2" className="block text-xs font-bold text-[#0F2942] mb-1">
              {current.slug === "faq" ? "Introductory Subtitle" : "Policy Content"}
            </label>
            <textarea id="pg-field-2"
              rows={current.slug === "faq" ? 2 : 12}
              value={current.content}
              onChange={(e) => updateCurrent({ content: e.target.value })}
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#CFE7FA] bg-[#F4FAFF]"
            />
          </div>

          {current.slug === "faq" && (
            <div className="space-y-3 pt-2 border-t border-[#E8F4FD]">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#0F2942]">
                  FAQ Questions &amp; Answers
                </h3>
                <button
                  type="button"
                  onClick={() =>
                    updateCurrent({
                      faqs: [...(current.faqs || []), { question: "", answer: "" }],
                    })
                  }
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0F2942] text-white text-xs font-semibold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Question
                </button>
              </div>

              {(current.faqs || []).map((faq, idx) => (
                <div key={idx} className="p-4 rounded-xl border border-[#CFE7FA] bg-[#F4FAFF] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <input
                      type="text"
                      value={faq.question}
                      onChange={(e) => {
                        const copy = [...(current.faqs || [])];
                        copy[idx] = { ...copy[idx], question: e.target.value };
                        updateCurrent({ faqs: copy });
                      }}
                      aria-label={`Question ${idx + 1}`}
                      placeholder="Question..."
                      className="flex-1 px-3 py-2 text-sm font-semibold rounded-lg border border-[#CFE7FA] bg-white"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const copy = (current.faqs || []).filter((_, i) => i !== idx);
                        updateCurrent({ faqs: copy });
                      }}
                      aria-label={`Remove question ${idx + 1}`}
                      className="p-2 text-red-500 hover:bg-red-50 rounded-lg cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <textarea
                    rows={2}
                    value={faq.answer}
                    onChange={(e) => {
                      const copy = [...(current.faqs || [])];
                      copy[idx] = { ...copy[idx], answer: e.target.value };
                      updateCurrent({ faqs: copy });
                    }}
                    aria-label={`Answer ${idx + 1}`}
                    placeholder="Answer..."
                    className="w-full px-3 py-2 text-xs rounded-lg border border-[#CFE7FA] bg-white"
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}
    </AdminShell>
  );
}

