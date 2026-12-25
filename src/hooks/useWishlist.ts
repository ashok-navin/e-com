"use client";

import { useCallback, useEffect, useState } from "react";

/**
 * Single source for the wishlist: synced with PostgreSQL (/api/wishlist) when a database
 * is connected, with localStorage "drbeepys_wishlist" as instant client cache / local fallback.
 * Every heart on the page stays in sync through the "wishlistUpdated" event.
 */
const KEY = "drbeepys_wishlist";
const EVENT = "wishlistUpdated";
let dbSyncInitiated = false;

export function readWishlist(): string[] {
  try {
    const raw = localStorage.getItem(KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function writeWishlist(ids: string[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(Array.from(new Set(ids))));
    window.dispatchEvent(new Event(EVENT));
  } catch {
    // storage unavailable (private mode): the heart still toggles for this page view
  }
}

function syncWishlistToServer(ids: string[]): void {
  fetch("/api/wishlist", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ids }),
  }).catch(() => {});
}

export function useWishlist() {
  const [ids, setIds] = useState<string[]>([]);

  useEffect(() => {
    const sync = () => setIds(readWishlist());
    sync();

    if (!dbSyncInitiated) {
      dbSyncInitiated = true;
      fetch("/api/wishlist", { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!data?.success || !data.persisted) return;
          const serverIds = Array.isArray(data.ids) ? data.ids.filter((x: unknown): x is string => typeof x === "string") : [];
          const localIds = readWishlist();
          if (serverIds.length > 0) {
            writeWishlist(serverIds);
          } else if (localIds.length > 0) {
            syncWishlistToServer(localIds);
          }
        })
        .catch(() => {});
    }

    window.addEventListener(EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const has = useCallback((id: string) => ids.includes(id), [ids]);

  /** Toggles a product and returns the new state (true = now saved). */
  const toggle = useCallback((id: string): boolean => {
    const current = readWishlist();
    const saved = !current.includes(id);
    const next = saved ? [...current, id] : current.filter((x) => x !== id);
    writeWishlist(next);
    fetch("/api/wishlist", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "toggle", productId: id }),
    }).catch(() => {});
    return saved;
  }, []);

  const remove = useCallback((id: string) => {
    const next = readWishlist().filter((x) => x !== id);
    writeWishlist(next);
    syncWishlistToServer(next);
  }, []);

  const clear = useCallback(() => {
    writeWishlist([]);
    fetch("/api/wishlist", { method: "DELETE" }).catch(() => {});
  }, []);

  return { ids, has, toggle, remove, clear, count: ids.length };
}
