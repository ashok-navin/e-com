"use client";

import React, { createContext, useContext, useState, useEffect } from "react";
import { fetchPublicSettings } from "@/lib/public-settings";
import { Product, CartItem } from "@/types";
import { flyToCart } from "@/lib/fly-to-cart";
import { calculateDeliveryCharge, freeShippingMin, isDeliveryConfigured, optionalAmount } from "@/lib/delivery-rules";
import { useT } from "@/lib/i18n/client";

export type ToastTone = "success" | "warning" | "error" | "info";

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastMessage {
  id: string;
  title: string;
  message: string;
  image?: string;
  type: ToastTone;
  /** Extra status line, e.g. "Qty 2 · 3 items in cart" */
  meta?: string;
  actions?: ToastAction[];
  /** Auto-dismiss delay; paused while hovered or focused */
  durationMs: number;
}

export interface ToastOptions {
  type?: ToastTone;
  meta?: string;
  actions?: ToastAction[];
  durationMs?: number;
}

export type CartLine = CartItem;

/** Amounts the owner set in admin. Missing = not set up yet (never guessed). */
export interface ShippingTierSettings {
  tier1MaxAmount?: number;
  tier1DeliveryFee?: number;
  tier2MaxAmount?: number;
  tier2DeliveryFee?: number;
  freeShippingMinAmount?: number;
}

interface CartContextType {
  cart: CartItem[];
  addToCart: (
    product: Product,
    quantity?: number,
    selectedWeight?: string,
    eventOrElement?: React.MouseEvent | MouseEvent | HTMLElement | null
  ) => void;
  removeFromCart: (productId: string, selectedWeight?: string) => void;
  updateQuantity: (productId: string, quantity: number, selectedWeight?: string) => void;
  clearCart: () => void;
  totalItems: number;
  subtotal: number;
  shippingSettings: ShippingTierSettings;
  /** null when delivery charges are not set up yet */
  deliveryCharge: number | null;
  deliveryConfigured: boolean;
  /** 0 when no free-delivery threshold is set */
  freeShippingThreshold: number;
  freeShippingRemaining: number;
  freeShippingProgress: number;
  calculateDelivery: (amount: number) => number | null;
  isCartOpen: boolean;
  openCart: () => void;
  closeCart: () => void;
  isSearchOpen: boolean;
  openSearch: () => void;
  closeSearch: () => void;
  quickViewProduct: Product | null;
  openQuickView: (product: Product) => void;
  closeQuickView: () => void;
  toasts: ToastMessage[];
  removeToast: (id: string) => void;
  showToast: (title: string, message: string, image?: string, options?: ToastOptions) => void;
  /** Removes a cart line and offers an Undo toast that restores the exact line (variant + quantity). */
  removeWithUndo: (productId: string, selectedWeight?: string) => void;
  /** Increments every time something is added; the cart badge uses it to replay its bounce. */
  cartPulse: number;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const t = useT();
  const [cart, setCart] = useState<CartItem[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [quickViewProduct, setQuickViewProduct] = useState<Product | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [isMounted, setIsMounted] = useState(false);
  const [shippingSettings, setShippingSettings] = useState<ShippingTierSettings>({});

  // Fetch shipping settings from API
  useEffect(() => {
    const fetchSettings = async () => {
      try {
        const settings = await fetchPublicSettings();
        if (settings) {
          setShippingSettings({
            tier1MaxAmount: optionalAmount(settings.tier1MaxAmount),
            tier1DeliveryFee: optionalAmount(settings.tier1DeliveryFee),
            tier2MaxAmount: optionalAmount(settings.tier2MaxAmount),
            tier2DeliveryFee: optionalAmount(settings.tier2DeliveryFee),
            freeShippingMinAmount: optionalAmount(settings.freeShippingMinAmount),
          });
        }
      } catch {}
    };
    fetchSettings();
  }, []);

  // Load from local storage + hydrate from PostgreSQL (/api/cart)
  const dbHydratedRef = React.useRef(false);
  const dbPersistedRef = React.useRef(false);

  useEffect(() => {
    setIsMounted(true);
    let localItems: CartItem[] = [];
    try {
      const saved = localStorage.getItem("drbeepys_cart");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          localItems = parsed;
          setCart(parsed);
        }
      }
    } catch {
      // LocalStorage unavailable
    }

    fetch("/api/cart", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data?.success || !data.persisted) return;
        dbPersistedRef.current = true;
        if (Array.isArray(data.items) && data.items.length > 0) {
          setCart(data.items);
        } else if (localItems.length > 0) {
          // Migrate guest localStorage items into PostgreSQL cart once
          fetch("/api/cart", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              items: localItems.map((i) => ({
                productId: i.product.id,
                quantity: i.quantity,
                selectedWeight: i.selectedWeight || i.product.weight,
              })),
            }),
          }).catch(() => {});
        }
      })
      .catch(() => {})
      .finally(() => {
        dbHydratedRef.current = true;
      });
  }, []);

  // Save to local storage and persist to PostgreSQL (/api/cart)
  useEffect(() => {
    if (!isMounted) return;
    try {
      localStorage.setItem("drbeepys_cart", JSON.stringify(cart));
    } catch {
      // ignore
    }
    if (!dbHydratedRef.current || !dbPersistedRef.current) return;
    const timer = setTimeout(() => {
      fetch("/api/cart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: cart.map((i) => ({
            productId: i.product.id,
            quantity: i.quantity,
            selectedWeight: i.selectedWeight || i.product.weight,
          })),
        }),
      }).catch(() => {});
    }, 200);
    return () => clearTimeout(timer);
  }, [cart, isMounted]);

  const [cartPulse, setCartPulse] = useState(0);

  // Auto-dismiss is handled by each toast (so it can pause on hover/focus); the stack keeps at most 3.
  const showToast = (title: string, message: string, image?: string, options: ToastOptions = {}) => {
    const id = Date.now().toString() + Math.random().toString(36).substring(2, 5);
    const toast: ToastMessage = {
      id,
      title,
      message,
      image,
      type: options.type || "success",
      meta: options.meta,
      actions: options.actions,
      durationMs: options.durationMs ?? (options.actions?.length ? 5000 : 4000),
    };
    setToasts((prev) => [...prev, toast].slice(-3));
  };

  const removeToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const lineWeight = (item: CartItem) => item.selectedWeight || item.product.weight || "Standard";

  const addToCart = (
    product: Product,
    quantity = 1,
    selectedWeight?: string,
    eventOrElement?: React.MouseEvent | MouseEvent | HTMLElement | null
  ) => {
    const displayName = product.displayName || product.name;
    const itemWeight = selectedWeight || product.weight || "Standard";

    // Out of stock: warning (not a success), nothing is added and nothing flies
    const isOutOfStock =
      (product.stock !== undefined && product.stock !== null && product.stock <= 0) ||
      product.inStock === false;
    if (isOutOfStock) {
      showToast(t("toast.unavailable"), t("toast.outOfStockMsg", { name: displayName }), product.image, { type: "warning" });
      return;
    }

    // Respect the stock the store reports; the server re-checks stock again at checkout
    const existing = cart.find((item) => item.product.id === product.id && lineWeight(item) === itemWeight);
    const alreadyInCart = existing?.quantity || 0;
    let addQty = quantity;
    if (typeof product.stock === "number" && alreadyInCart + quantity > product.stock) {
      addQty = Math.max(0, product.stock - alreadyInCart);
      if (addQty === 0) {
        showToast(
          t("toast.maxQty"),
          t("toast.maxQtyMsg", { stock: product.stock, name: displayName, n: alreadyInCart }),
          product.image,
          { type: "warning", actions: [{ label: t("toast.viewCart"), onClick: () => setIsCartOpen(true) }] }
        );
        return;
      }
    }

    // Parabolic "fly to cart" (skipped automatically for reduced motion)
    try {
      const activeEv =
        eventOrElement || (typeof window !== "undefined" ? (window.event as MouseEvent | undefined) : undefined);
      flyToCart(activeEv, product.image, addQty);
    } catch {
      // purely decorative
    }

    setCart((prev) => {
      const existingIndex = prev.findIndex(
        (item) =>
          item.product.id === product.id &&
          (item.selectedWeight || item.product.weight || "Standard") === itemWeight
      );
      if (existingIndex > -1) {
        const updated = [...prev];
        updated[existingIndex] = {
          ...updated[existingIndex],
          quantity: updated[existingIndex].quantity + addQty,
        };
        return updated;
      } else {
        return [
          ...prev,
          {
            product: { ...product, weight: itemWeight },
            quantity: addQty,
            selectedWeight: itemWeight,
          },
        ];
      }
    });
    setCartPulse((n) => n + 1);

    const newLineQty = alreadyInCart + addQty;
    const newTotal = totalItems + addQty;
    const capped = addQty < quantity;
    showToast(
      capped ? t("toast.addedLimit", { n: addQty }) : t("toast.added"),
      `${displayName}${itemWeight && itemWeight !== "Standard" ? ` · ${itemWeight}` : ""}`,
      product.image,
      {
        type: capped ? "warning" : "success",
        meta: t(newTotal === 1 ? "toast.meta1" : "toast.metaN", { n: newLineQty, total: newTotal }),
        actions: [
          { label: t("toast.viewCart"), onClick: () => setIsCartOpen(true) },
          {
            label: t("toast.undo"),
            onClick: () => {
              // Take back exactly what this tap added
              setCart((prev) =>
                prev
                  .map((item) =>
                    item.product.id === product.id && lineWeight(item) === itemWeight
                      ? { ...item, quantity: item.quantity - addQty }
                      : item
                  )
                  .filter((item) => item.quantity > 0)
              );
            },
          },
        ],
      }
    );
  };

  const removeWithUndo = (productId: string, selectedWeight?: string) => {
    const index = cart.findIndex(
      (item) => item.product.id === productId && (!selectedWeight || lineWeight(item) === selectedWeight)
    );
    if (index < 0) return;
    const removed = cart[index];
    removeFromCart(productId, selectedWeight);
    showToast(t("toast.removed"), removed.product.displayName || removed.product.name, removed.product.image, {
      type: "info",
      actions: [
        {
          label: t("toast.undo"),
          onClick: () =>
            setCart((prev) => {
              if (prev.some((i) => i.product.id === productId && lineWeight(i) === lineWeight(removed))) return prev;
              const next = [...prev];
              next.splice(Math.min(index, next.length), 0, removed);
              return next;
            }),
        },
      ],
    });
  };

  const removeFromCart = (productId: string, selectedWeight?: string) => {
    setCart((prev) =>
      prev.filter((item) => {
        if (item.product.id !== productId) return true;
        if (selectedWeight) {
          const w = item.selectedWeight || item.product.weight || "Standard";
          return w !== selectedWeight;
        }
        return false;
      })
    );
  };

  const updateQuantity = (productId: string, quantity: number, selectedWeight?: string) => {
    if (quantity <= 0) {
      removeFromCart(productId, selectedWeight);
      return;
    }
    setCart((prev) =>
      prev.map((item) => {
        const matchesProduct = item.product.id === productId;
        const w = item.selectedWeight || item.product.weight || "Standard";
        const matchesWeight = !selectedWeight || w === selectedWeight;
        if (matchesProduct && matchesWeight) {
          return { ...item, quantity };
        }
        return item;
      })
    );
  };

  const clearCart = () => {
    setCart([]);
  };

  const totalItems = cart.reduce((sum, item) => sum + item.quantity, 0);
  const subtotal = cart.reduce((sum, item) => sum + item.product.price * item.quantity, 0);

  // Same rules as the server (src/lib/delivery-rules.ts); the server re-prices at checkout.
  const calculateDelivery = (amount: number): number | null => calculateDeliveryCharge(amount, shippingSettings);

  const deliveryConfigured = isDeliveryConfigured(shippingSettings);
  const deliveryCharge = calculateDelivery(subtotal);
  const freeShippingThreshold = freeShippingMin(shippingSettings) ?? 0;
  const freeShippingRemaining = freeShippingThreshold > 0 ? Math.max(0, freeShippingThreshold - subtotal) : 0;
  const freeShippingProgress = freeShippingThreshold > 0 ? Math.min(100, (subtotal / freeShippingThreshold) * 100) : 0;

  const openCart = () => setIsCartOpen(true);
  const closeCart = () => setIsCartOpen(false);

  const openSearch = () => setIsSearchOpen(true);
  const closeSearch = () => setIsSearchOpen(false);

  const openQuickView = (product: Product) => setQuickViewProduct(product);
  const closeQuickView = () => setQuickViewProduct(null);

  return (
    <CartContext.Provider
      value={{
        cart,
        addToCart,
        removeFromCart,
        updateQuantity,
        clearCart,
        totalItems,
        subtotal,
        shippingSettings,
        deliveryCharge,
        deliveryConfigured,
        freeShippingThreshold,
        freeShippingRemaining,
        freeShippingProgress,
        calculateDelivery,
        isCartOpen,
        openCart,
        closeCart,
        isSearchOpen,
        openSearch,
        closeSearch,
        quickViewProduct,
        openQuickView,
        closeQuickView,
        toasts,
        removeToast,
        showToast,
        removeWithUndo,
        cartPulse,
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

export function useCart() {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error("useCart must be used within a CartProvider");
  }
  return context;
}
