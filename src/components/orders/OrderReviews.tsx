"use client";

import React, { useEffect, useState } from "react";
import { Star } from "lucide-react";

interface Item {
  productId: string;
  name: string;
  reviewed: boolean;
}

/**
 * Review form on the customer's order page, shown only for a delivered order. Uses the signed order token
 * from the page link; one review per product per order; reviews wait for admin approval.
 * English only for now.
 */
export function OrderReviews({ orderId, token, className = "" }: { orderId: string; token: string; className?: string }) {
  const [items, setItems] = useState<Item[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [thanks, setThanks] = useState("");

  useEffect(() => {
    let alive = true;
    fetch(`/api/orders/review?id=${encodeURIComponent(orderId)}&t=${encodeURIComponent(token)}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => alive && setItems(d?.success && Array.isArray(d.items) ? d.items : []))
      .catch(() => alive && setItems([]));
    return () => {
      alive = false;
    };
  }, [orderId, token]);

  if (!items || !items.length || !token) return null;

  const submit = async (productId: string) => {
    setError("");
    if (rating < 1) return setError("Please choose a star rating.");
    if (!comment.trim()) return setError("Please write a few words about the product.");
    setBusy(true);
    try {
      const res = await fetch("/api/orders/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: orderId, t: token, productId, rating, comment }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setError(data.error || "Could not save your review.");
        if (res.status === 409) setItems((cur) => cur && cur.map((i) => (i.productId === productId ? { ...i, reviewed: true } : i)));
        return;
      }
      setItems((cur) => cur && cur.map((i) => (i.productId === productId ? { ...i, reviewed: true } : i)));
      setThanks(data.message || "Thank you! Your review will appear after it is checked.");
      setOpen(null);
      setRating(0);
      setComment("");
    } catch {
      setError("Could not save your review.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section id="review" aria-labelledby="order-review-heading" className={`bg-white rounded-3xl border border-stone-200/80 shadow-card p-5 sm:p-7 ${className}`}>
      <h2 id="order-review-heading" className="font-serif text-lg font-bold text-[#0F2942]">Review your products</h2>
      <p className="text-sm text-stone-600 mt-1">Reviews are checked before they are shown on the store.</p>
      {thanks && (
        <p role="status" className="mt-3 text-sm text-[#2F6B3A] bg-[#EEF5EF] rounded-xl px-3.5 py-2.5">{thanks}</p>
      )}
      <ul className="divide-y divide-stone-100 mt-3">
        {items.map((i) => (
          <li key={i.productId} className="py-3">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-semibold text-[#0F2942] min-w-0 break-words">{i.name}</span>
              {i.reviewed ? (
                <span className="text-xs text-stone-600 shrink-0">Reviewed</span>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setOpen(open === i.productId ? null : i.productId);
                    setRating(0);
                    setComment("");
                    setError("");
                  }}
                  aria-expanded={open === i.productId}
                  className="shrink-0 min-h-[44px] px-4 rounded-full border border-stone-300 text-sm font-semibold text-[#0F2942] hover:border-[#0F2942]"
                >
                  Write a review
                </button>
              )}
            </div>
            {open === i.productId && !i.reviewed && (
              <form
                className="mt-3 space-y-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  void submit(i.productId);
                }}
              >
                <fieldset>
                  <legend className="text-xs text-stone-600 mb-1">Your rating</legend>
                  <div className="flex gap-1">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        aria-label={`${n} star${n > 1 ? "s" : ""}`}
                        aria-pressed={rating === n}
                        onClick={() => setRating(n)}
                        className="w-11 h-11 flex items-center justify-center rounded-full hover:bg-stone-100"
                      >
                        <Star className={`w-6 h-6 ${n <= rating ? "fill-[#C9A227] text-[#C9A227]" : "text-stone-400"}`} aria-hidden="true" />
                      </button>
                    ))}
                  </div>
                </fieldset>
                <div>
                  <label htmlFor={`rv-${i.productId}`} className="text-xs text-stone-600">Your review</label>
                  <textarea
                    id={`rv-${i.productId}`}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    maxLength={1000}
                    rows={4}
                    className="mt-1 w-full rounded-xl border border-stone-300 p-3 text-sm text-[#0F2942]"
                  />
                </div>
                {error && <p role="alert" className="text-sm text-[#9B1C1C]">{error}</p>}
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[44px] px-5 rounded-full bg-[#0284C7] text-white text-sm font-semibold disabled:opacity-60"
                >
                  {busy ? "Sending…" : "Send review"}
                </button>
              </form>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
