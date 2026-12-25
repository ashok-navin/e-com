"use client";

import React, { useState, useEffect, useRef } from "react";
import { DELIVERY_NOT_SET_UP } from "@/lib/delivery-rules";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ExitIntentModal } from "@/components/checkout/ExitIntentModal";
import AddressFields, { AddressFormValue, EMPTY_ADDRESS } from "@/components/checkout/AddressFields";
import { GIFT_MESSAGE_MAX } from "@/lib/validation";
import { ADDRESS_FIELDS, ShippingAddress, composeAddress, shippingAddressErrors, validateShippingAddress } from "@/lib/indian-address";
import {
  CreditCard,
  Building2,
  Truck,
  Lock,
  Shield,
  ShieldCheck,
  Package,
  Check,
  CheckCircle2,
  Mail,
  Phone,
  User,
  FileText,
  MapPin,
  ShoppingBag,
  Loader2,
  AlertCircle,
  ArrowLeft,
  Tag,
  Eye,
  EyeOff,
  UserPlus,
  Copy,
  Gift,
} from "lucide-react";
import { m, useReducedMotion } from "motion/react";
import { useCart } from "@/context/CartContext";
import { Button, ButtonLink } from "@/components/ui/Button";
import { CheckMark, EmptyState, ProgressSteps, StatusRow } from "@/components/ui/Feedback";
import {
  EmptyCartIllustration,
  OrderPlacedIllustration,
  PaymentFailedIllustration,
  PaymentPendingIllustration,
} from "@/components/illustrations";
import { Money, QuantityStepper } from "@/components/shop/CartDrawer";
import { DURATION, EASE } from "@/lib/motion";
import { DeliveryRide, ParcelLoader } from "@/components/motion/MicroAnimations";
import { useT, useTM, useLocale } from "@/lib/i18n/client";
import { localizedName } from "@/lib/i18n/content";
import type { TFunction } from "@/lib/i18n/core";

/* ── Payment method options ── */
const PAYMENT_METHODS = [
  {
    id: "upi",
    title: "UPI",
    subtitle: "Pay instantly using any UPI app",
    icon: CreditCard,
    recommended: true,
    badges: [
      { label: "GPay", bg: "bg-blue-50", text: "text-blue-700", border: "border-blue-200" },
      { label: "PhonePe", bg: "bg-purple-50", text: "text-purple-700", border: "border-purple-200" },
      { label: "Paytm", bg: "bg-sky-50", text: "text-sky-700", border: "border-sky-200" },
      { label: "Amazon", bg: "bg-amber-50", text: "text-amber-700", border: "border-amber-200" },
    ],
  },
  {
    id: "card",
    title: "Credit / Debit Card",
    subtitle: "Visa, Mastercard, Rupay & more",
    icon: CreditCard,
    recommended: false,
    badges: [
      { label: "VISA", bg: "bg-blue-50", text: "text-blue-800", border: "border-blue-200" },
      { label: "Mastercard", bg: "bg-orange-50", text: "text-orange-700", border: "border-orange-200" },
      { label: "RuPay", bg: "bg-brand-primaryLight", text: "text-brand-primary", border: "border-brand-cream200" },
    ],
  },
  {
    id: "netbanking",
    title: "Net Banking",
    subtitle: "Pay using your bank account",
    icon: Building2,
    recommended: false,
    badges: [
      { label: "All major banks", bg: "bg-stone-50", text: "text-stone-600", border: "border-stone-200" },
    ],
  },
  {
    id: "cod",
    title: "Cash on Delivery",
    subtitle: "Pay when you receive your order",
    icon: Truck,
    recommended: false,
    badges: [
      { label: "COD", bg: "bg-green-50", text: "text-green-700", border: "border-green-200" },
    ],
  },
];

/* ── Order line shape used by the summary ── */
interface OrderItem {
  id: string;
  key?: string;
  name: string;
  weight: string;
  price: number;
  image: string;
  quantity: number;
  stock?: number;
}

/* ── Checkout phases: every label describes what is really happening right now ── */
type PayPhase = "idle" | "account" | "preparing" | "razorpay" | "confirming" | "cod";
type PayErrorKind = "error" | "cancelled" | "failed" | "captured";
/** Server refusals the shopper can fix here (409 from POST /api/orders or /api/create-order) */
type ConflictCode = "out_of_stock" | "coupon_unavailable";

function conflictCodeOf(data: any): ConflictCode | undefined {
  const c = data?.code;
  return c === "out_of_stock" || c === "coupon_unavailable" ? c : undefined;
}

/* ── COD idempotency: one key per checkout attempt, kept until an order succeeds or the cart changes ── */
const IDEMPOTENCY_STORAGE_KEY = "drbeepys_checkout_attempt";

function newAttemptKey(): string {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  } catch {}
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
}

/** Returns the stored key for this cart (or creates one). Works without sessionStorage (key per call). */
function checkoutAttemptKey(cartSignature: string): string {
  try {
    const stored = JSON.parse(sessionStorage.getItem(IDEMPOTENCY_STORAGE_KEY) || "null");
    if (stored && stored.sig === cartSignature && typeof stored.key === "string" && stored.key) return stored.key;
  } catch {}
  const key = newAttemptKey();
  try {
    sessionStorage.setItem(IDEMPOTENCY_STORAGE_KEY, JSON.stringify({ sig: cartSignature, key }));
  } catch {}
  return key;
}

function clearCheckoutAttemptKey() {
  try {
    sessionStorage.removeItem(IDEMPOTENCY_STORAGE_KEY);
  } catch {}
}

/* ── Saved addresses (signed-in customers) ── */
interface SavedAddress {
  id: string;
  label?: string;
  fullName: string;
  phone: string;
  address: string;
  /** Structured parts; absent on addresses saved before the structured form */
  line1?: string;
  landmark?: string;
  city?: string;
  state?: string;
  pincode?: string;
  isDefault: boolean;
}

const oneLine = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim();

/** Form values for a stored structured address. */
function formFromShipping(a: { line1?: string; landmark?: string; city?: string; state?: string; pincode?: string }): AddressFormValue {
  return { line1: a.line1 || "", landmark: a.landmark || "", city: a.city || "", state: a.state || "", pincode: a.pincode || "" };
}

/**
 * An address stored only as free text (before the structured form) goes into the first line,
 * so nothing the shopper typed is lost; city, state and PIN code are then asked for.
 */
function formFromLegacyText(text: unknown): AddressFormValue {
  return { ...EMPTY_ADDRESS, line1: oneLine(text).slice(0, 200) };
}

function formFromSaved(a: SavedAddress): AddressFormValue {
  return a.line1 && a.pincode ? formFromShipping(a) : formFromLegacyText(a.address);
}

const isBlankAddress = (a: AddressFormValue) => ADDRESS_FIELDS.every((f) => !a[f].trim());

/* ── Captured-payment recovery: ask the server whether the webhook created the order ── */
const RECOVERY_POLL_MS = 5000;
const RECOVERY_MAX_MS = 2 * 60_000;
type RecoveryState = "idle" | "checking" | "paused" | "gave_up";

function formatElapsed(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function trackHref(orderId: string, token?: string | null): string {
  return `/order/${encodeURIComponent(orderId)}${token ? `?t=${encodeURIComponent(token)}` : ""}`;
}

const PHASE_LABEL: Record<Exclude<PayPhase, "idle">, string> = {
  account: "Creating your account…",
  preparing: "Preparing secure payment…",
  razorpay: "Complete your payment in the Razorpay window",
  confirming: "Payment received — confirming your order…",
  cod: "Placing your order…",
};

class CheckoutError extends Error {
  kind: PayErrorKind;
  code?: ConflictCode;
  constructor(kind: PayErrorKind, message: string, code?: ConflictCode) {
    super(message);
    this.name = "CheckoutError";
    this.kind = kind;
    this.code = code;
  }
}

/* ── One-shot celebration on the success screen (≤ 1.2 s, skipped under reduced motion) ── */
const CONFETTI = [
  { x: -110, y: -60, c: "#38BDF8", d: 0 },
  { x: -70, y: -105, c: "#0284C7", d: 0.05 },
  { x: -20, y: -120, c: "#38BDF8", d: 0.1 },
  { x: 35, y: -115, c: "#0284C7", d: 0.03 },
  { x: 80, y: -95, c: "#38BDF8", d: 0.08 },
  { x: 115, y: -50, c: "#0284C7", d: 0.12 },
  { x: -120, y: 5, c: "#0284C7", d: 0.15 },
  { x: 120, y: 10, c: "#38BDF8", d: 0.06 },
];

function Celebration() {
  const reduce = useReducedMotion();
  if (reduce) return null;
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center justify-center">
      {CONFETTI.map((p, i) => (
        <m.span
          key={i}
          className="absolute w-2 h-2 rounded-full"
          style={{ backgroundColor: p.c }}
          initial={{ opacity: 0, x: 0, y: 0, scale: 0.5 }}
          animate={{ opacity: [0, 1, 0], x: p.x, y: p.y, scale: 1 }}
          transition={{ duration: DURATION.slow * 2, delay: p.d, ease: EASE.entrance }}
        />
      ))}
    </div>
  );
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="text-xs text-status-error font-medium mt-1 animate-enter">
      {message}
    </p>
  );
}


/* ── Razorpay Standard Checkout helpers ── */
function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if ((window as any).Razorpay) return resolve(true);
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => resolve(true);
    s.onerror = () => resolve(false);
    document.body.appendChild(s);
  });
}

/** Creates a Razorpay order, opens the modal, verifies the signature. Resolves with the 3 proof fields. */
async function collectRazorpayPayment(opts: {
  t: TFunction;
  customer: { fullName: string; email: string; phone: string; address: string };
  items: { id: string; quantity: number; weight?: string }[];
  couponCode?: string;
  expectedTotal: number;
  paymentMethod: string;
  isGift?: boolean;
  giftMessage?: string;
  /** Called when the Razorpay window opens, and when Razorpay reports a captured payment */
  onPhase: (phase: "razorpay" | "confirming") => void;
  /** Called with the Razorpay order id once the server has created it (needed for recovery) */
  onOrderCreated?: (razorpayOrderId: string) => void;
}): Promise<Record<string, string>> {
  const loaded = await loadRazorpayScript();
  if (!loaded) throw new Error(opts.t("ck.razorpayLoad"));

  // The server prices the cart itself; we only say what is in it
  const orderRes = await fetch("/api/create-order", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      customer: opts.customer,
      items: opts.items,
      couponCode: opts.couponCode,
      expectedTotal: opts.expectedTotal,
      paymentMethod: opts.paymentMethod,
      isGift: opts.isGift || undefined,
      giftMessage: opts.isGift ? opts.giftMessage || undefined : undefined,
    }),
  });
  const orderData = await orderRes.json().catch(() => null);
  if (!orderRes.ok || !orderData?.success) {
    throw new CheckoutError("error", orderData?.error || opts.t("ck.startFail"), conflictCodeOf(orderData));
  }
  if (typeof orderData.order_id === "string") opts.onOrderCreated?.(orderData.order_id);

  return new Promise((resolve, reject) => {
    // Razorpay lets the shopper retry inside its window after a failure, so a failure is only
    // reported once the window is closed (a later success still resolves normally).
    let lastFailure: string | null = null;
    const rzp = new (window as any).Razorpay({
      key: orderData.key_id || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID,
      amount: orderData.amount,
      currency: orderData.currency,
      order_id: orderData.order_id,
      name: "Buddy Craftwork",
      description: opts.t("ck.rzpName"),
      prefill: { name: opts.customer.fullName, email: opts.customer.email, contact: opts.customer.phone },
      theme: { color: "#0284C7" },
      modal: {
        ondismiss: () =>
          reject(
            lastFailure
              ? new CheckoutError("failed", lastFailure)
              : new CheckoutError("cancelled", opts.t("ck.cancelled"))
          ),
      },
      // The server verifies this signature itself when the order is created (POST /api/orders)
      handler: (response: Record<string, string>) => {
        opts.onPhase("confirming");
        resolve({
          razorpay_payment_id: response.razorpay_payment_id,
          razorpay_order_id: response.razorpay_order_id,
          razorpay_signature: response.razorpay_signature,
        });
      },
    });
    rzp.on("payment.failed", (resp: any) => {
      lastFailure = resp?.error?.description || opts.t("ck.payFailed");
    });
    opts.onPhase("razorpay");
    rzp.open();
  });
}

export function CheckoutClient() {
  const t = useT();
  const locale = useLocale();
  const tm = useTM();
  const { cart, updateQuantity, removeWithUndo, subtotal, clearCart, calculateDelivery } = useCart();

  const [selectedPayment, setSelectedPayment] = useState("cod");
  const [isGift, setIsGift] = useState(false);
  const [giftMessage, setGiftMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [phase, setPhase] = useState<PayPhase>("idle");
  const [formError, setFormError] = useState("");
  const [payError, setPayError] = useState<{ kind: PayErrorKind; message: string; code?: ConflictCode } | null>(null);
  const [placedOrder, setPlacedOrder] = useState<any>(null);
  /** Signed token for /order/<id>?t=… (from the POST /api/orders or recovery response) */
  const [placedToken, setPlacedToken] = useState<string | null>(null);
  /** Razorpay order id of the current online attempt (used to recover after a captured payment) */
  const [razorpayOrderId, setRazorpayOrderId] = useState<string | null>(null);
  const [recovery, setRecovery] = useState<RecoveryState>("idle");
  const [recoveryElapsed, setRecoveryElapsed] = useState(0);
  const [recoveryRun, setRecoveryRun] = useState(0);
  const [copied, setCopied] = useState(false);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const touch = (field: string) => setTouched((t) => (t[field] ? t : { ...t, [field]: true }));
  const paymentCaptured = payError?.kind === "captured";

  // While the order is being confirmed after a captured payment, warn before the tab is closed.
  useEffect(() => {
    if (phase !== "confirming") return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [phase]);

  useEffect(() => () => {
    if (copyTimer.current) clearTimeout(copyTimer.current);
  }, []);

  /* ── Order items always come from the real cart (no demo data) ── */
  const isRealCart = cart.length > 0;

  const orderItems: OrderItem[] = cart.map((item) => {
        const itemWeight = item.selectedWeight || item.product.weight || "Standard";
        return {
          id: item.product.id,
          key: `${item.product.id}-${itemWeight}`,
          name: item.product.name,
          weight: itemWeight,
          price: item.product.price,
          image: item.product.image,
          quantity: item.quantity,
          stock: item.product.stock,
        };
      });

  // Display-only names (Tamil when chosen and available); orderItems/order lines keep the English name
  const shownNames = new Map(cart.map((c) => [c.product.id, localizedName(c.product, locale)]));

  /* ── What is in the cart (ids, packs, quantities): a change starts a new checkout attempt ── */
  const cartSignature = orderItems
    .map((i) => `${i.id}:${i.weight}:${i.quantity}`)
    .sort()
    .join("|");
  useEffect(() => {
    // An empty cart is also the state before the saved cart loads, so it does not reset the attempt
    if (!cartSignature) return;
    try {
      const stored = JSON.parse(sessionStorage.getItem(IDEMPOTENCY_STORAGE_KEY) || "null");
      if (stored && stored.sig !== cartSignature) clearCheckoutAttemptKey();
    } catch {}
  }, [cartSignature]);


  /* ── User Auth State (Flipkart / Meesho style 1st order account creation) ── */
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [authMode, setAuthMode] = useState<"register" | "login">("register");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  /** Guest checkout is the default; an account (and its password) is only created when the shopper opts in */
  const [createAccount, setCreateAccount] = useState(false);
  const [loginIdentifier, setLoginIdentifier] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loggingIn, setLoggingIn] = useState(false);
  const [loginError, setLoginError] = useState("");

  /* ── Billing form ── */
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [addr, setAddr] = useState<AddressFormValue>(EMPTY_ADDRESS);
  const setAddrField = (field: keyof AddressFormValue, value: string) => setAddr((a) => ({ ...a, [field]: value }));
  const shippingCheck = validateShippingAddress(addr);
  const shipping: ShippingAddress | undefined = shippingCheck.ok ? shippingCheck.value : undefined;
  /** Single-line form of the address (what older screens and the CRM read); "" until the fields are valid */
  const address = shipping ? composeAddress(shipping) : "";
  /** Pre-fill from the account (latest order's address, else the structured profile address, else the old free-text one) without overwriting what is already there */
  const prefillAddress = (lastShipping: unknown, legacyText: unknown, profileParts?: unknown) => {
    const last = validateShippingAddress(lastShipping);
    const profile = validateShippingAddress(profileParts);
    const next = last.ok
      ? formFromShipping(last.value)
      : profile.ok
        ? formFromShipping(profile.value)
        : oneLine(legacyText)
          ? formFromLegacyText(legacyText)
          : null;
    if (next) setAddr((cur) => (isBlankAddress(cur) ? next : cur));
  };
  const [sameAsDelivery, setSameAsDelivery] = useState(true);

  /* ── Saved addresses for signed-in customers ── */
  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>([]);
  const [maxAddresses, setMaxAddresses] = useState(10);
  const [selectedAddressId, setSelectedAddressId] = useState<string>("new");
  const [saveNewAddress, setSaveNewAddress] = useState(false);
  const currentUserId: string | null = currentUser?.id ? String(currentUser.id) : null;

  const applySavedAddress = (a: SavedAddress) => {
    setSelectedAddressId(a.id);
    setFullName(a.fullName);
    setPhone(String(a.phone).replace(/\D/g, "").slice(0, 10));
    setAddr(formFromSaved(a));
  };

  /** Typing in a delivery field after picking a saved address turns it into a new address */
  const markAddressEdited = () => {
    if (selectedAddressId !== "new") setSelectedAddressId("new");
  };

  useEffect(() => {
    if (!currentUserId) {
      setSavedAddresses([]);
      setSelectedAddressId("new");
      return;
    }
    let cancelled = false;
    fetch("/api/customers/addresses", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data?.success || !Array.isArray(data.addresses)) return;
        const list: SavedAddress[] = data.addresses;
        setSavedAddresses(list);
        if (typeof data.max === "number") setMaxAddresses(data.max);
        const preferred = list.find((a) => a.isDefault) || list[0];
        if (preferred) {
          setSelectedAddressId(preferred.id);
          setFullName(preferred.fullName);
          setPhone(String(preferred.phone).replace(/\D/g, "").slice(0, 10));
          setAddr(formFromSaved(preferred));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [currentUserId]);

  const [lookingUpCustomer, setLookingUpCustomer] = useState(false);
  const [autoFillSuccess, setAutoFillSuccess] = useState("");

  /* ── Check if returning customer is already logged in or previously ordered ── */
  useEffect(() => {
    // The server session (httpOnly cookie) is the source of truth, not localStorage
    fetch("/api/customers/me")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        const c = data?.success ? data.customer : null;
        if (c) {
          setCurrentUser(c);
          if (c.name) setFullName(c.name);
          if (c.email) setEmail(c.email);
          if (c.phone) setPhone(String(c.phone).replace(/\D/g, "").slice(0, 10));
          prefillAddress(data.lastShipping, c.address, c.addressParts);
          setAutoFillSuccess(t("ck.welcomeBack", { name: c.name || t("ck.valuedCustomer") }));
          try {
            localStorage.setItem("drbeepys_user", JSON.stringify(c));
          } catch {}
        } else {
          // Stale browser-side login (session expired): forget it
          try {
            localStorage.removeItem("drbeepys_user");
            localStorage.removeItem("last_order_customer");
          } catch {}
        }
      })
      .catch(() => {});
  }, []);

  /* ── When an email/phone already has an account we ask the shopper to log in (no personal data is revealed) ── */
  const checkExistingCustomer = async (identifier: string) => {
    if (currentUser) return;
    const clean = identifier.trim();
    if (!clean) return;
    const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean);
    const digits = clean.replace(/\D/g, "");
    const isPhone = digits.length === 10;

    if (!isEmail && !isPhone) return;

    try {
      setLookingUpCustomer(true);
      const res = await fetch(`/api/customers?lookup=${encodeURIComponent(clean)}`);
      const data = await res.json();
      if (data.success && data.exists) {
        setAuthMode("login");
        setLoginIdentifier(clean);
        setAutoFillSuccess(t("ck.foundAccount"));
      }
    } catch {
      // silently ignore lookup network failure
    } finally {
      setLookingUpCustomer(false);
    }
  };

  const handleQuickLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError("");
    if (!loginIdentifier.trim()) {
      setLoginError(t("ck.loginIdReq"));
      return;
    }
    if (!loginPassword) {
      setLoginError(t("ck.loginPwReq"));
      return;
    }

    setLoggingIn(true);
    try {
      const res = await fetch("/api/customers/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: loginIdentifier.trim(), password: loginPassword }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setLoginError(tm(data.error || "") || t("ck.loginFail"));
        return;
      }
      localStorage.setItem("drbeepys_user", JSON.stringify(data.customer));
      localStorage.setItem("last_order_customer", JSON.stringify(data.customer));
      setCurrentUser(data.customer);
      if (data.customer.name) setFullName(data.customer.name);
      if (data.customer.email) setEmail(data.customer.email);
      if (data.customer.phone) setPhone(data.customer.phone.replace(/\D/g, "").slice(0, 10));
      const me = await fetch("/api/customers/me", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null);
      prefillAddress(me?.lastShipping, data.customer.address, data.customer.addressParts);
      setAutoFillSuccess(t("ck.welcomeLogged", { name: data.customer.name || t("ck.valuedCustomer") }));
      setLoginError("");
    } catch (err: any) {
      setLoginError(err.message || t("ck.loginFail2"));
    } finally {
      setLoggingIn(false);
    }
  };

  /* ── Calculations & Coupons ── */
  const calcSubtotal = subtotal;
  // null = the store hasn't set delivery charges yet; the server refuses the order too
  const deliveryCharge = calculateDelivery(calcSubtotal);

  // "id:qty:pack,..." so the server can apply category rules using real prices
  const couponItemsParam = orderItems
    .map((i) => `${encodeURIComponent(i.id)}:${i.quantity}:${encodeURIComponent(i.weight)}`)
    .join(",");

  const [couponCode, setCouponCode] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<string>("");
  const [discount, setDiscount] = useState(0);
  const [couponError, setCouponError] = useState("");
  const [couponSuccess, setCouponSuccess] = useState("");
  const [validatingCoupon, setValidatingCoupon] = useState(false);

  /* ── Check for coupon from URL or sessionStorage on mount ── */
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const urlCoupon = params.get("coupon") || sessionStorage.getItem("applied_coupon_code");
      if (urlCoupon && !appliedCoupon) {
        const code = urlCoupon.trim().toUpperCase();
        setCouponCode(code);
        fetch(`/api/coupons?code=${encodeURIComponent(code)}&subtotal=${calcSubtotal}&items=${couponItemsParam}`)
          .then((res) => res.json())
          .then((data) => {
            if (data.success && data.valid) {
              setAppliedCoupon(code);
              setDiscount(data.discount || 0);
              setCouponSuccess(t("ck.couponSaved", { code, amount: data.discount }));
              setCouponError("");
            } else {
              setAppliedCoupon("");
              setDiscount(0);
              setCouponError(tm(data.error || "") || t("ck.couponNo"));
            }
          })
          .catch(() => {});
      }
    } catch {}
  }, []);

  /* ── Strict Coupon Revalidation on Subtotal change ── */
  useEffect(() => {
    if (appliedCoupon) {
      fetch(`/api/coupons?code=${encodeURIComponent(appliedCoupon)}&subtotal=${calcSubtotal}&items=${couponItemsParam}`)
        .then((res) => res.json())
        .then((data) => {
          if (!data.success || !data.valid) {
            const removed = appliedCoupon;
            setAppliedCoupon("");
            setDiscount(0);
            setCouponSuccess("");
            setCouponError(tm(data.error || "") || t("ck.couponRemoved", { code: removed }));
            try {
              sessionStorage.removeItem("applied_coupon_code");
            } catch {}
          } else {
            setDiscount(data.discount || 0);
            setCouponSuccess(t("ck.couponSaved", { code: appliedCoupon, amount: data.discount }));
          }
        })
        .catch(() => {});
    }
  }, [calcSubtotal, appliedCoupon, couponItemsParam]);

  const grandTotal = Math.max(0, calcSubtotal + (deliveryCharge ?? 0) - discount);
  const itemCount = orderItems.reduce((sum, i) => sum + i.quantity, 0);

  /* ── The same rules handlePlaceOrder enforces, surfaced inline and as the button's disabled reason ── */
  const addressErrors = shippingAddressErrors(addr);
  const fieldErrors: Record<string, string> = {
    fullName: !fullName.trim() ? t("err.name") : "",
    phone: !phone.trim()
      ? t("err.phone")
      : phone.replace(/\D/g, "").length !== 10
      ? t("err.phone10")
      : "",
    email:
      !email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ? t("err.email") : "",
    line1: tm(addressErrors.line1 || ""),
    landmark: tm(addressErrors.landmark || ""),
    city: tm(addressErrors.city || ""),
    state: tm(addressErrors.state || ""),
    pincode: tm(addressErrors.pincode || ""),
    password:
      !currentUser && authMode === "register" && createAccount && (!password || password.length < 6)
        ? t("err.password")
        : "",
  };
  const shownError = (field: string) => (touched[field] ? fieldErrors[field] : "");
  const disabledReason = paymentCaptured
    ? t("ck.paidNoRepay")
    : orderItems.length === 0
    ? t("ck.cartEmpty")
    : deliveryCharge === null
    ? tm(DELIVERY_NOT_SET_UP)
    : fieldErrors.fullName ||
      fieldErrors.phone ||
      fieldErrors.email ||
      tm(shippingCheck.ok ? "" : shippingCheck.error) ||
      (!currentUser && authMode === "login" ? t("ck.loginAbove") : fieldErrors.password);

  /* ── Exit-intent: ask before a shopper with a real cart leaves checkout ── */
  const router = useRouter();
  const [exitOpen, setExitOpen] = useState(false);
  const exitTargetRef = useRef<string | null>(null); // internal href, or "back" for the browser back button
  const bypassRef = useRef(false);
  const guardActive = isRealCart && !placedOrder && !paymentCaptured;

  useEffect(() => {
    if (!guardActive) return;

    // Extra history entry so the browser Back button can be caught once
    if (!window.history.state?.ckExit) {
      window.history.pushState({ ...(window.history.state || {}), ckExit: true }, "");
    }

    const onPopState = () => {
      if (bypassRef.current) return;
      window.history.pushState({ ...(window.history.state || {}), ckExit: true }, "");
      exitTargetRef.current = "back";
      setExitOpen(true);
    };

    const onLinkClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const anchor = (e.target as HTMLElement | null)?.closest?.("a");
      if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download")) return;
      const href = anchor.getAttribute("href");
      if (!href || href.startsWith("#")) return;
      let url: URL;
      try {
        url = new URL(href, window.location.href);
      } catch {
        return;
      }
      if (url.origin !== window.location.origin || url.pathname === window.location.pathname) return;
      e.preventDefault();
      e.stopPropagation();
      exitTargetRef.current = url.pathname + url.search + url.hash;
      setExitOpen(true);
    };

    window.addEventListener("popstate", onPopState);
    document.addEventListener("click", onLinkClick, true);
    return () => {
      window.removeEventListener("popstate", onPopState);
      document.removeEventListener("click", onLinkClick, true);
    };
  }, [guardActive]);

  const handleStay = () => {
    exitTargetRef.current = null;
    setExitOpen(false);
  };

  const handleExit = (reasons: string[], other: string) => {
    const target = exitTargetRef.current;
    setExitOpen(false);

    if (reasons.length > 0 || other) {
      fetch("/api/checkout-feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reasons, other, cartTotal: grandTotal, itemCount: orderItems.length }),
        keepalive: true,
      }).catch(() => {});
    }

    bypassRef.current = true;
    if (target && target !== "back") {
      router.replace(target);
    } else if (target === "back") {
      window.history.go(-2);
      // Opened checkout directly (nothing to go back to) → fall back to the cart
      setTimeout(() => {
        if (window.location.pathname === "/checkout") router.replace("/cart");
      }, 400);
    } else {
      router.replace("/cart");
    }
  };

  const handleApplyCoupon = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const code = couponCode.trim().toUpperCase();
    if (!code) return;

    setValidatingCoupon(true);
    setCouponError("");
    setCouponSuccess("");
    try {
      const res = await fetch(`/api/coupons?code=${encodeURIComponent(code)}&subtotal=${calcSubtotal}&items=${couponItemsParam}`);
      const data = await res.json();
      if (data.success && data.valid) {
        setAppliedCoupon(code);
        setDiscount(data.discount || 0);
        setCouponSuccess(t("ck.couponSaved", { code, amount: data.discount }));
        setCouponError("");
        try {
          sessionStorage.setItem("applied_coupon_code", code);
        } catch {}
      } else {
        setAppliedCoupon("");
        setDiscount(0);
        setCouponError(tm(data.error || "") || tm("Invalid coupon code."));
        try {
          sessionStorage.removeItem("applied_coupon_code");
        } catch {}
      }
    } catch {
      setCouponError(t("cart.couponFail"));
    } finally {
      setValidatingCoupon(false);
    }
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon("");
    setDiscount(0);
    setCouponCode("");
    setCouponSuccess("");
    setCouponError("");
    try {
      sessionStorage.removeItem("applied_coupon_code");
    } catch {}
  };

  /* ── Place Order Handler (Live to CRM/DB) ── */
  const handlePlaceOrder = async () => {
    // A captured payment must never be charged again from this screen
    if (paymentCaptured || submitting) return;
    setFormError("");
    setPayError(null);
    setTouched({ fullName: true, phone: true, email: true, line1: true, landmark: true, city: true, state: true, pincode: true, password: true });

    if (!fullName.trim()) {
      setFormError(t("err.name"));
      return;
    }
    if (!phone.trim()) {
      setFormError(t("err.phone"));
      return;
    }
    const cleanPhone = phone.replace(/\D/g, "");
    if (cleanPhone.length !== 10) {
      setFormError(t("err.phone10"));
      return;
    }
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setFormError(t("err.email"));
      return;
    }
    if (!shippingCheck.ok) {
      setFormError(shippingCheck.error);
      document.getElementById(`ck-${shippingCheck.field}`)?.focus();
      return;
    }
    const shippingParts = shippingCheck.value;
    if (orderItems.length === 0) {
      setFormError(t("ck.cartEmptyAdd"));
      return;
    }

    // 1st Order Account Creation Requirement (Meesho / Flipkart style)
    let activeCustomer = currentUser;
    if (!activeCustomer) {
      // 1. Does this email or phone already belong to an account? Then the shopper must log in first
      //    (we never sign anyone in, or reveal their saved details, based on an email/phone alone).
      try {
        for (const ident of [email.trim(), cleanPhone]) {
          const checkRes = await fetch(`/api/customers?lookup=${encodeURIComponent(ident)}`);
          const checkData = await checkRes.json();
          if (checkData.success && checkData.exists) {
            setAuthMode("login");
            setLoginIdentifier(ident);
            setFormError(t("ck.accountExists"));
            return;
          }
        }
      } catch {}

      // 2. Guest checkout is the default. An account is created only if the shopper asked for one.
      if (!createAccount) {
        setSubmitting(true);
      } else if (!activeCustomer) {
        if (!password || password.length < 6) {
          setFormError(t("ck.passwordOrGuest"));
          return;
        }

        setSubmitting(true);
        setPhase("account");
        try {
          const regRes = await fetch("/api/customers", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              name: fullName.trim(),
              email: email.trim(),
              phone: cleanPhone,
              password: password,
              address: address.trim(),
            }),
          });
          const regData = await regRes.json();
          if (!regRes.ok || !regData.success) {
            throw new Error((tm(regData.error || "") || t("ck.registerFail")) + " " + t("ck.untickGuest"));
          }
          activeCustomer = regData.customer;
          setCurrentUser(activeCustomer);
          try {
            localStorage.setItem("drbeepys_user", JSON.stringify(activeCustomer));
            localStorage.setItem("last_order_customer", JSON.stringify(activeCustomer));
          } catch {}
        } catch (regErr: any) {
          setPayError({ kind: "error", message: regErr.message || t("ck.accountFail") });
          setSubmitting(false);
          setPhase("idle");
          return;
        }
      } else {
        setSubmitting(true);
      }
    } else {
      setSubmitting(true);
    }

    setPhase(selectedPayment === "cod" ? "cod" : "preparing");
    try {
      const paymentMethodName =
        selectedPayment === "cod"
          ? "Cash on Delivery"
          : selectedPayment === "upi"
          ? "UPI"
          : selectedPayment === "card"
          ? "Credit / Debit Card"
          : "Net Banking";

      // The browser only tells the server WHAT is in the cart. Prices, delivery and discount are recomputed there.
      // The server composes the single-line address from these parts and validates them again
      const customerPayload = {
        fullName: fullName.trim(),
        email: email.trim(),
        phone: cleanPhone,
        address: composeAddress(shippingParts),
        shipping: shippingParts,
      };
      const linePayload = orderItems.map((item) => ({
        id: item.id,
        quantity: item.quantity,
        weight: item.weight,
      }));

      let orderBody: Record<string, unknown>;

      let paidPaymentId: string | null = null;
      if (selectedPayment === "cod") {
        orderBody = {
          customer: customerPayload,
          items: linePayload,
          couponCode: appliedCoupon || undefined,
          paymentMethod: paymentMethodName,
          isGift: isGift || undefined,
          giftMessage: isGift ? giftMessage.trim() || undefined : undefined,
          // Same key on a retry → the server returns the order it already created (no duplicate)
          idempotencyKey: checkoutAttemptKey(cartSignature),
        };
      } else {
        // Online payment: the server creates the payment for the exact total, then saves the order after Razorpay confirms it
        const razorpayProof = await collectRazorpayPayment({
          t,
          customer: customerPayload,
          items: linePayload,
          couponCode: appliedCoupon || undefined,
          expectedTotal: grandTotal,
          paymentMethod: paymentMethodName,
          isGift,
          giftMessage: giftMessage.trim(),
          onPhase: setPhase,
          onOrderCreated: setRazorpayOrderId,
        });
        orderBody = { razorpay: razorpayProof };
        paidPaymentId = razorpayProof.razorpay_payment_id;
        if (razorpayProof.razorpay_order_id) setRazorpayOrderId(razorpayProof.razorpay_order_id);
      }

      let data: any = null;
      let ok = false;
      try {
        const res = await fetch("/api/orders", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(orderBody),
        });
        data = await res.json().catch(() => null);
        ok = res.ok && Boolean(data?.success);
      } catch {
        ok = false;
      }
      if (!ok) {
        if (paidPaymentId) {
          // The payment already succeeded. The Razorpay webhook still creates the order, so the
          // shopper must NOT be told to try again (that would charge them twice).
          throw new CheckoutError(
            "captured",
            t("ck.captured", { id: paidPaymentId })
          );
        }
        throw new CheckoutError("error", tm(data?.error || "") || t("ck.placeFail"), conflictCodeOf(data));
      }
      clearCheckoutAttemptKey();

      // Optional: keep the new delivery address on the account (never blocks the confirmation)
      if (saveNewAddress && currentUser && selectedAddressId === "new") {
        fetch("/api/customers/addresses", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ fullName: fullName.trim(), phone: cleanPhone, ...shippingParts }),
        }).catch(() => {});
      }

      // Ensure customer session remains active for future 1-click orders (autofill next orders)
      const customerSession = {
        id: activeCustomer?.id || `cust-${Date.now()}`,
        name: fullName.trim(),
        email: email.trim(),
        phone: cleanPhone,
        address: address.trim(),
      };
      try {
        localStorage.setItem("drbeepys_user", JSON.stringify(customerSession));
        localStorage.setItem("last_order_customer", JSON.stringify(customerSession));
      } catch {}
      setCurrentUser(customerSession);

      if (isRealCart) {
        clearCart();
      }
      setPlacedToken(typeof data.accessToken === "string" ? data.accessToken : null);
      setPlacedOrder(data.order);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err: any) {
      console.error("Order submit failed:", err);
      setPayError({
        kind: err instanceof CheckoutError ? err.kind : "error",
        message: err?.message || t("ck.placeFail"),
        code: err instanceof CheckoutError ? err.code : undefined,
      });
    } finally {
      setSubmitting(false);
      setPhase("idle");
    }
  };

  /* ── Captured payment, unconfirmed order: poll the server (the Razorpay webhook may have created it) ── */
  const recoveryContext = useRef({ fullName, email, phone, address, shipping, saveNewAddress, selectedAddressId, signedIn: false });
  useEffect(() => {
    recoveryContext.current = {
      fullName,
      email,
      phone,
      address,
      shipping,
      saveNewAddress,
      selectedAddressId,
      signedIn: Boolean(currentUser),
    };
  });

  useEffect(() => {
    if (!paymentCaptured || !razorpayOrderId) return;
    const start = Date.now();
    let stopped = false;
    let pollTimer: ReturnType<typeof setTimeout> | null = null;
    let tickTimer: ReturnType<typeof setInterval> | null = null;

    const clearTimers = () => {
      if (pollTimer) clearTimeout(pollTimer);
      if (tickTimer) clearInterval(tickTimer);
      pollTimer = null;
      tickTimer = null;
    };
    const stop = (next: RecoveryState) => {
      stopped = true;
      clearTimers();
      setRecovery(next);
    };
    const tick = () => setRecoveryElapsed(Math.floor((Date.now() - start) / 1000));

    const onConfirmed = async (orderId: string, token: string | null) => {
      stop("idle");
      let order: any = null;
      try {
        const qs = new URLSearchParams({ id: orderId });
        if (token) qs.set("t", token);
        const res = await fetch(`/api/orders/track?${qs.toString()}`, { cache: "no-store" });
        const data = await res.json().catch(() => null);
        if (res.ok && data?.success && data.order) order = data.order;
      } catch {}
      const ctx = recoveryContext.current;
      if (ctx.saveNewAddress && ctx.signedIn && ctx.selectedAddressId === "new" && ctx.shipping) {
        fetch("/api/customers/addresses", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ fullName: ctx.fullName.trim(), phone: ctx.phone, ...ctx.shipping }),
        }).catch(() => {});
      }
      clearCheckoutAttemptKey();
      clearCart();
      setPlacedToken(token);
      // If the order details could not be loaded, show only what we know for certain: the order number
      setPlacedOrder(
        order || {
          id: orderId,
          paymentStatus: "paid",
          customer: { fullName: ctx.fullName.trim(), email: ctx.email.trim(), phone: ctx.phone, address: ctx.address.trim() },
        }
      );
      setPayError(null);
      window.scrollTo({ top: 0, behavior: "smooth" });
    };

    const poll = async () => {
      if (stopped || document.hidden) return;
      try {
        const res = await fetch(`/api/orders/status?razorpay_order_id=${encodeURIComponent(razorpayOrderId)}`, {
          cache: "no-store",
        });
        const data = await res.json().catch(() => null);
        if (stopped) return;
        if (data?.success && data.state === "confirmed" && typeof data.orderId === "string") {
          await onConfirmed(data.orderId, typeof data.accessToken === "string" ? data.accessToken : null);
          return;
        }
      } catch {
        // network hiccup: try again on the next tick
      }
      if (stopped) return;
      if (Date.now() - start >= RECOVERY_MAX_MS) {
        stop("gave_up");
        return;
      }
      if (!document.hidden) pollTimer = setTimeout(poll, RECOVERY_POLL_MS);
    };

    const resume = () => {
      if (stopped) return;
      if (Date.now() - start >= RECOVERY_MAX_MS) {
        stop("gave_up");
        return;
      }
      setRecovery("checking");
      tick();
      tickTimer = setInterval(tick, 1000);
      poll();
    };

    const onVisibility = () => {
      if (stopped) return;
      if (document.hidden) {
        clearTimers();
        setRecovery("paused");
      } else {
        clearTimers();
        resume();
      }
    };

    if (document.hidden) setRecovery("paused");
    else resume();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stopped = true;
      clearTimers();
      document.removeEventListener("visibilitychange", onVisibility);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- restarts only for a new captured payment or "Check again"
  }, [paymentCaptured, razorpayOrderId, recoveryRun]);

  /** The shopper reviews the cart page (bypasses the exit-intent prompt: they are not leaving) */
  const goToCart = () => {
    bypassRef.current = true;
    router.push("/cart");
  };

  const copyOrderId = async () => {
    try {
      await navigator.clipboard.writeText(String(placedOrder?.id ?? ""));
      setCopied(true);
      if (copyTimer.current) clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard unavailable (permissions / insecure context): the number stays visible to copy by hand
    }
  };

  /* ── Order success: rendered only from the order the server returned ── */
  if (placedOrder) {
    const paid = placedOrder.paymentStatus === "paid";
    const isCod = /cash on delivery|cod/i.test(String(placedOrder.paymentMethod || ""));
    const hasDetails = placedOrder.totalAmount != null;
    const paymentLine = paid ? t("ck.payReceived") : isCod ? t("ck.payOnDelivery") : t("ck.payPending");
    // Never tick a step that has not happened: for unpaid orders, payment comes after delivery.
    const steps = paid
      ? [{ label: t("ck.stepCart") }, { label: t("ck.stepPayment"), note: t("ck.stepPaid") }, { label: t("ck.stepDelivery"), note: t("ck.stepNext") }]
      : [{ label: t("ck.stepCart") }, { label: t("ck.stepDelivery"), note: t("ck.stepNext") }, { label: t("ck.stepPayment"), note: isCod ? t("ck.payOnDelivery") : t("ck.stepPending") }];
    return (
      <section className="min-h-[70vh] flex flex-col items-center justify-center py-10 sm:py-12 px-4 sm:px-6">
        <ProgressSteps className="mb-8" steps={steps} current={paid ? 2 : 1} />

        <div className="max-w-xl w-full bg-white rounded-3xl border border-stone-200/80 shadow-2xl p-6 sm:p-10 text-center animate-enter-scale">
          <div className="relative mx-auto w-fit">
            <OrderPlacedIllustration size="lg" className="w-48 h-48 sm:w-60 sm:h-60" />
            <span className="absolute bottom-5 right-1 w-14 h-14 rounded-full bg-status-success text-white flex items-center justify-center ring-4 ring-white shadow-md">
              <CheckMark className="w-8 h-8" />
            </span>
            <Celebration />
          </div>

          <p className="mt-2 inline-block text-xs uppercase tracking-wider font-bold text-status-success bg-status-successLight px-3.5 py-1 rounded-full">
            {t("ck.placed")}
          </p>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[#0F2942] mt-3">
            {placedOrder.customer?.fullName ? t("ck.thanksName", { name: placedOrder.customer.fullName }) : t("ck.thanks")}
          </h1>
          <p className="text-stone-500 text-sm mt-1.5">{t("ck.received")}</p>
          <DeliveryRide label={t("ck.ride")} />

          {/* Order number + copy */}
          <div className="mt-5 inline-flex items-center gap-2 rounded-2xl border border-stone-200 bg-[#faf8f3] pl-4 pr-1 py-1 max-w-full">
            <span className="text-xs text-stone-500 shrink-0">{t("ck.orderNo")}</span>
            <span className="font-mono font-bold text-sm text-[#0F2942] truncate">{placedOrder.id}</span>
            <button
              type="button"
              onClick={copyOrderId}
              className="min-h-[44px] min-w-[44px] px-3 rounded-xl text-xs font-semibold text-[#0284C7] hover:bg-[#E0F2FE] transition-colors duration-fast inline-flex items-center gap-1.5 shrink-0"
              aria-label={copied ? t("ck.copied") : t("ck.copy")}
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4 animate-pop" strokeWidth={3} aria-hidden="true" /> {t("ck.copiedShort")}
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" aria-hidden="true" /> {t("ck.copyShort")}
                </>
              )}
            </button>
            <span className="sr-only" role="status" aria-live="polite">
              {copied ? t("ck.copiedClip") : ""}
            </span>
          </div>

          {hasDetails && (
          <div className="mt-6 bg-[#faf8f3] rounded-2xl p-5 border border-stone-200/80 text-left space-y-3 text-xs">
            <div className="flex justify-between items-center gap-3 pb-2.5 border-b border-stone-200">
              <span className="text-stone-500">{t("ck.payMethod")}</span>
              <span className="font-bold text-[#0F2942] text-right">{tm(String(placedOrder.paymentMethod || ""))}</span>
            </div>
            <div className="flex justify-between items-center gap-3 pb-2.5 border-b border-stone-200">
              <span className="text-stone-500">{t("ck.payment")}</span>
              <span
                className={`font-semibold px-2 py-0.5 rounded ${
                  paid ? "text-status-success bg-status-successLight" : "text-status-warning bg-status-warningLight"
                }`}
              >
                {paymentLine}
              </span>
            </div>
            <div className="flex justify-between items-center gap-3 pb-2.5 border-b border-stone-200">
              <span className="text-stone-500">{t("ck.totalAmount")}</span>
              <span className="font-bold text-base text-[#0F2942]">
                <Money value={Number(placedOrder.totalAmount) || 0} />
              </span>
            </div>
            {placedOrder.isGift && (
              <div className="flex flex-col gap-1 pb-2.5 border-b border-stone-200" data-testid="ck-placed-gift">
                <span className="font-semibold text-[#0F2942]">{t("ord.giftOrder")}</span>
                {placedOrder.giftMessage && (
                  <span className="text-stone-700 whitespace-pre-line break-words">{placedOrder.giftMessage}</span>
                )}
              </div>
            )}
            <div className="pt-1">
              <span className="text-stone-500 block mb-1">{t("ck.deliveringTo")}</span>
              <div className="font-medium text-stone-700 whitespace-pre-line bg-white p-3 rounded-xl border border-stone-200">
                {placedOrder.customer.address}
                <div className="text-stone-500 mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span>{t("ck.phoneLine", { phone: placedOrder.customer.phone })}</span>
                  {placedOrder.customer.email && <span className="break-all">{placedOrder.customer.email}</span>}
                </div>
              </div>
            </div>
          </div>
          )}
          {!hasDetails && (
            <p className="mt-6 text-sm text-stone-600">
              {t("ck.paidConfirmed")}
            </p>
          )}

          <div className="mt-8 flex flex-col sm:flex-row gap-3 justify-center">
            <ButtonLink href={trackHref(String(placedOrder.id), placedToken)} size="lg" icon={<Truck className="w-4 h-4" aria-hidden="true" />}>
              {t("ck.track")}
            </ButtonLink>
            <ButtonLink href="/shop" size="lg" variant="secondary" icon={<ShoppingBag className="w-4 h-4" aria-hidden="true" />}>
              {t("ck.continueShop")}
            </ButtonLink>
          </div>
        </div>
      </section>
    );
  }
  /* ── Empty cart: nothing to check out ── */
  if (orderItems.length === 0) {
    return (
      <section className="min-h-[60vh] flex items-center justify-center py-12 px-4">
        <div className="bg-white rounded-3xl px-6 py-10 sm:p-10 max-w-md w-full border border-stone-100 shadow-card">
          <EmptyState
            illustration={<EmptyCartIllustration size="md" />}
            title={t("cart.empty")}
            actions={<ButtonLink href="/shop">{t("cart.continue")}</ButtonLink>}
          >
            {t("ck.emptyAdd")}
          </EmptyState>
        </div>
      </section>
    );
  }

  return (
    <section className="relative">
      {/* ── Decorative leaf corners ── */}
      <div className="absolute top-0 left-0 w-40 h-40 opacity-[0.08] pointer-events-none">
        <svg viewBox="0 0 200 200" className="w-full h-full text-[#0284C7]" fill="currentColor">
          <path d="M0,0 Q60,20 80,80 Q40,120 0,200 Z" />
          <path d="M20,0 Q100,40 120,120 Q60,80 0,40 Z" opacity="0.5" />
        </svg>
      </div>
      <div className="absolute top-0 right-0 w-40 h-40 opacity-[0.08] pointer-events-none transform scale-x-[-1]">
        <svg viewBox="0 0 200 200" className="w-full h-full text-[#0284C7]" fill="currentColor">
          <path d="M0,0 Q60,20 80,80 Q40,120 0,200 Z" />
          <path d="M20,0 Q100,40 120,120 Q60,80 0,40 Z" opacity="0.5" />
        </svg>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10">
        {/* ── Top Navigation: Back to Cart Button & Breadcrumb ── */}
        <div className="flex items-center justify-between gap-3 mb-6">
          <Link
            href="/cart"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-stone-200/90 bg-white hover:bg-[#E0F2FE] text-stone-700 hover:text-[#0284C7] text-xs sm:text-sm font-semibold transition-all shadow-xs cursor-pointer group"
          >
            <ArrowLeft className="w-4 h-4 text-stone-500 group-hover:-translate-x-0.5 group-hover:text-[#0284C7] transition-transform" />
            <span>{t("ck.backCart")}</span>
          </Link>

          <nav aria-label={t("ck.breadcrumb")} className="text-xs text-[#736C66] hidden sm:flex items-center gap-1.5">
            <Link href="/" className="hover:text-[#0284C7] transition-colors">{t("ck.home")}</Link>
            <span>/</span>
            <Link href="/cart" className="hover:text-[#0284C7] transition-colors">{t("ck.cart")}</Link>
            <span>/</span>
            <span className="text-[#0284C7] font-semibold">{t("ck.checkout")}</span>
          </nav>
        </div>

        {/* ── Step Indicator ── */}
        <ProgressSteps
          className="mb-8"
          current={1}
          steps={[{ label: t("ck.stepCart") }, { label: t("ck.stepDeliveryDetails") }, { label: t("ck.stepPayment") }]}
        />

        {/* ── Page Heading ── */}
        <div className="text-center mb-10">
          <h1 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-bold text-[#0F2942] tracking-tight">
            {t("ck.title")}
          </h1>
          <p className="text-stone-500 text-sm sm:text-base mt-2">
            {t("ck.subtitle")}
          </p>
        </div>

        {/* ── Main Content Grid ── */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* ═══════ LEFT COLUMN ═══════ */}
          <div className="lg:col-span-7">
            <fieldset disabled={submitting} className="min-w-0 m-0 p-0 border-0 space-y-6">
            {/* ── Billing Details ── */}
            <div className="bg-white rounded-2xl border border-stone-100 shadow-card p-6 sm:p-8">
              <div className="flex items-center gap-3 mb-6">
                <div className="w-9 h-9 rounded-xl bg-[#E0F2FE] text-[#0284C7] flex items-center justify-center">
                  <FileText className="w-4.5 h-4.5" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="font-serif text-lg font-bold text-[#0F2942]">
                      {t("ck.billing")}
                    </h2>
                    {lookingUpCustomer && (
                      <span role="status" className="inline-flex items-center gap-1 text-xs font-medium text-[#0284C7] bg-[#E0F2FE] px-2 py-0.5 rounded-full">
                        <Loader2 className="w-3 h-3 animate-spin motion-status" aria-hidden="true" /> Checking account…
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-stone-500">
                    {currentUser
                      ? t("ck.savedDetails")
                      : t("ck.createOnce")}
                  </p>
                </div>
              </div>

              {/* ── Logged In Account Badge (Returning Customer - Flipkart/Meesho Style) ── */}
              {currentUser ? (
                <div className="bg-[#f0f7ef] border-2 border-[#0284C7]/30 rounded-2xl p-4 sm:p-4.5 mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-full bg-[#0284C7] text-white flex items-center justify-center shrink-0">
                      <CheckCircle2 className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-xs font-bold uppercase tracking-wider text-[#0284C7]">Returning Customer (Autofilled)</p>
                        <span className="text-xs bg-brand-primaryLight text-brand-primaryDark px-2 py-0.5 rounded-full font-semibold">Active</span>
                      </div>
                      <p className="text-sm font-bold text-[#0F2942] truncate">{currentUser.name || fullName}</p>
                      <p className="text-xs text-stone-500 truncate">{phone ? `+91 ${phone} • ` : ""}{email}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      try {
                        localStorage.removeItem("drbeepys_user");
                        localStorage.removeItem("last_order_customer");
                      } catch {}
                      setCurrentUser(null);
                      setFullName("");
                      setPhone("");
                      setEmail("");
                      setAddr(EMPTY_ADDRESS);
                      setAutoFillSuccess("");
                    }}
                    className="text-xs text-stone-500 hover:text-red-600 font-semibold underline self-start sm:self-center cursor-pointer shrink-0"
                  >
                    {t("ck.changeAccount")}
                  </button>
                </div>
              ) : (
                /* ── 1st Order Account Creation Notice (Meesho / Flipkart Style) ── */
                <div className="bg-gradient-to-r from-brand-primaryLight/90 to-amber-50/70 border-2 border-[#0284C7]/25 rounded-2xl p-4 sm:p-5 mb-5 shadow-xs">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-[#0284C7] text-white flex items-center justify-center shrink-0">
                        <UserPlus className="w-5 h-5" />
                      </div>
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-[#0284C7]">{t("ck.guestTitle")}</p>
                        <p className="text-xs text-stone-600 mt-0.5">
                          {authMode === "register"
                            ? t("ck.guestText")
                            : t("ck.loginText")}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode(authMode === "register" ? "login" : "register");
                        setLoginError("");
                      }}
                      className="text-xs font-bold text-[#0284C7] hover:underline self-start sm:self-center shrink-0 cursor-pointer"
                    >
                      {authMode === "register" ? t("ck.toLogin") : t("ck.toGuest")}
                    </button>
                  </div>

                  {/* Quick Login Form when customer already has account */}
                  {authMode === "login" && (
                    <div className="mt-4 pt-4 border-t border-brand-cream200/60 space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-stone-700 mb-1">{t("ck.mobileOrEmail")}</label>
                          <input
                            type="text"
                            value={loginIdentifier}
                            onChange={(e) => setLoginIdentifier(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl border border-stone-300 text-xs text-[#0F2942] focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20 focus:border-[#0284C7] bg-white"
                            placeholder={t("ck.mobileOrEmailPh")}
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-stone-700 mb-1">{t("ck.password")}</label>
                          <input
                            type="password"
                            value={loginPassword}
                            onChange={(e) => setLoginPassword(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl border border-stone-300 text-xs text-[#0F2942] focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20 focus:border-[#0284C7] bg-white"
                            placeholder={t("ck.passwordPh")}
                          />
                        </div>
                      </div>
                      {loginError && (
                        <p role="alert" className="text-xs text-status-error font-medium animate-enter">
                          {loginError}
                        </p>
                      )}
                      <Button onClick={handleQuickLogin} state={loggingIn ? "loading" : "idle"} loadingLabel={t("ck.loggingIn")}>
                        {t("ck.loginContinue")}
                      </Button>
                    </div>
                  )}
                </div>
              )}

              {/* Autofill Notification Banner */}
              {autoFillSuccess && (
                <div role="status" className="bg-brand-primaryLight border border-brand-cream200 text-brand-primaryDark text-xs px-4 py-2.5 rounded-xl flex items-center gap-2 mb-4 animate-enter">
                  <CheckCircle2 className="w-4 h-4 text-brand-primary shrink-0" />
                  <span className="font-medium">{autoFillSuccess}</span>
                </div>
              )}

              {/* Saved addresses (signed-in customers) */}
              {currentUser && savedAddresses.length > 0 && (
                <fieldset className="mb-5 min-w-0">
                  <legend className="text-xs font-semibold text-stone-600 mb-2">{t("ck.deliverTo")}</legend>
                  <div className="space-y-2.5">
                    {savedAddresses.map((a) => {
                      const checked = selectedAddressId === a.id;
                      return (
                        <label
                          key={a.id}
                          className={`flex items-start gap-3 rounded-xl border-2 px-4 py-3 min-h-[44px] cursor-pointer transition-[border-color,background-color] duration-fast ${
                            checked ? "border-[#0284C7] bg-[#E0F2FE]/50" : "border-stone-200 bg-white hover:border-stone-300"
                          }`}
                        >
                          <input
                            type="radio"
                            name="ck-saved-address"
                            value={a.id}
                            checked={checked}
                            onChange={() => applySavedAddress(a)}
                            className="mt-1 w-4 h-4 accent-[#0284C7] shrink-0"
                          />
                          <span className="min-w-0 text-xs text-stone-600">
                            <span className="flex flex-wrap items-center gap-2">
                              <span className="font-bold text-sm text-[#0F2942]">{a.label || a.fullName}</span>
                              {a.isDefault && (
                                <span className="text-xs font-bold uppercase tracking-wider text-[#0284C7] bg-[#E0F2FE] px-2 py-0.5 rounded-full">
                                  {t("ck.default")}
                                </span>
                              )}
                            </span>
                            {a.label && <span className="block font-semibold text-stone-700 mt-0.5">{a.fullName}</span>}
                            <span className="block whitespace-pre-line mt-0.5">{a.address}</span>
                            <span className="block text-stone-500 mt-0.5">+91 {a.phone}</span>
                          </span>
                        </label>
                      );
                    })}
                    <label
                      className={`flex items-center gap-3 rounded-xl border-2 px-4 py-3 min-h-[44px] cursor-pointer transition-[border-color,background-color] duration-fast ${
                        selectedAddressId === "new" ? "border-[#0284C7] bg-[#E0F2FE]/50" : "border-stone-200 bg-white hover:border-stone-300"
                      }`}
                    >
                      <input
                        type="radio"
                        name="ck-saved-address"
                        value="new"
                        checked={selectedAddressId === "new"}
                        onChange={() => {
                          setSelectedAddressId("new");
                          setAddr(EMPTY_ADDRESS);
                          // Focus the address field so the shopper can type straight away
                          setTimeout(() => document.getElementById("ck-line1")?.focus(), 0);
                        }}
                        className="w-4 h-4 accent-[#0284C7] shrink-0"
                      />
                      <span className="font-bold text-sm text-[#0F2942]">{t("ck.newAddress")}</span>
                    </label>
                  </div>
                </fieldset>
              )}

              <div className="space-y-4">
                {/* Full name + Email */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="ck-name" className="block text-xs font-semibold text-stone-600 mb-1.5">
                      {t("ck.fullName")} <span className="text-red-400" aria-hidden="true">*</span>
                    </label>
                    <div className="relative">
                      <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-stone-400" aria-hidden="true" />
                      <input
                        id="ck-name"
                        type="text"
                        autoComplete="name"
                        required
                        value={fullName}
                        onChange={(e) => {
                          setFullName(e.target.value);
                          markAddressEdited();
                        }}
                        onBlur={() => touch("fullName")}
                        aria-invalid={Boolean(shownError("fullName"))}
                        aria-describedby={shownError("fullName") ? "ck-name-err" : undefined}
                        className={`w-full pl-10 pr-4 py-3 rounded-xl border text-sm text-[#0F2942] focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20 focus:border-[#0284C7] transition-colors ${shownError("fullName") ? "border-status-error" : "border-stone-200"}`}
                        placeholder={t("ck.fullNamePh")}
                      />
                    </div>
                    <FieldError id="ck-name-err" message={shownError("fullName")} />
                  </div>
                  <div>
                    <label htmlFor="ck-email" className="block text-xs font-semibold text-stone-600 mb-1.5">
                      {t("ck.emailLabel")} <span className="text-red-400" aria-hidden="true">*</span>
                    </label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-stone-400" aria-hidden="true" />
                      <input
                        id="ck-email"
                        type="email"
                        autoComplete="email"
                        required
                        aria-invalid={Boolean(shownError("email"))}
                        aria-describedby={shownError("email") ? "ck-email-err" : undefined}
                        value={email}
                        onChange={(e) => {
                          const val = e.target.value;
                          setEmail(val);
                          if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val.trim())) {
                            checkExistingCustomer(val);
                          }
                        }}
                        onBlur={() => {
                          touch("email");
                          if (email.trim()) checkExistingCustomer(email);
                        }}
                        className={`w-full pl-10 pr-4 py-3 rounded-xl border text-sm text-[#0F2942] focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20 focus:border-[#0284C7] transition-colors ${shownError("email") ? "border-status-error" : "border-stone-200"}`}
                        placeholder={t("ck.emailPh")}
                      />
                    </div>
                    <FieldError id="ck-email-err" message={shownError("email")} />
                  </div>
                </div>

                {/* Phone */}
                <div>
                  <label htmlFor="ck-phone" className="block text-xs font-semibold text-stone-600 mb-1.5">
                    {t("ck.phoneLabel")} <span className="text-red-400" aria-hidden="true">*</span>
                  </label>
                  <div className="relative">
                    <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-stone-400" aria-hidden="true" />
                    <span className="absolute left-10 top-1/2 -translate-y-1/2 text-sm text-stone-500 font-medium" aria-hidden="true">
                      +91
                    </span>
                    <input
                      id="ck-phone"
                      type="tel"
                      autoComplete="tel-national"
                      required
                      aria-invalid={Boolean(shownError("phone"))}
                      aria-describedby={shownError("phone") ? "ck-phone-err" : phone.length > 0 && phone.length < 10 ? "ck-phone-hint" : undefined}
                      value={phone}
                      onChange={(e) => {
                        const val = e.target.value.replace(/\D/g, "").slice(0, 10);
                        setPhone(val);
                        markAddressEdited();
                        if (val.length === 10) {
                          checkExistingCustomer(val);
                        }
                      }}
                      onBlur={() => {
                        touch("phone");
                        if (phone.length === 10) {
                          checkExistingCustomer(phone);
                        }
                      }}
                      onKeyDown={(e) => {
                        if (
                          phone.length >= 10 &&
                          !["Backspace", "Delete", "ArrowLeft", "ArrowRight", "Tab"].includes(e.key) &&
                          !e.ctrlKey &&
                          !e.metaKey
                        ) {
                          e.preventDefault();
                        }
                      }}
                      onPaste={(e) => {
                        e.preventDefault();
                        const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 10);
                        setPhone(pasted);
                      }}
                      maxLength={10}
                      pattern="[0-9]{10}"
                      inputMode="numeric"
                      className={`w-full pl-20 pr-4 py-3 rounded-xl border text-sm text-[#0F2942] focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20 focus:border-[#0284C7] transition-colors ${shownError("phone") ? "border-status-error" : "border-stone-200"}`}
                      placeholder={t("ck.phonePh")}
                    />
                  </div>
                  {shownError("phone") ? (
                    <FieldError id="ck-phone-err" message={shownError("phone")} />
                  ) : (
                    phone.length > 0 &&
                    phone.length < 10 && (
                      <p id="ck-phone-hint" className="text-xs text-status-warning mt-1">
                        {t("ck.phoneHint", { n: phone.length })}
                      </p>
                    )
                  )}
                </div>

                {/* Delivery address (structured: the courier needs city, state and PIN code) */}
                <fieldset className="min-w-0">
                  <legend className="flex items-center gap-1.5 text-sm font-bold text-[#0F2942] mb-3">
                    <MapPin className="w-4 h-4 text-[#0284C7]" aria-hidden="true" />
                    {t("ck.addressTitle")}
                  </legend>
                  <AddressFields
                    idPrefix="ck"
                    value={addr}
                    onChange={(field, value) => {
                      setAddrField(field, value);
                      markAddressEdited();
                    }}
                    onBlur={touch}
                    errors={{
                      line1: shownError("line1") || undefined,
                      landmark: shownError("landmark") || undefined,
                      city: shownError("city") || undefined,
                      state: shownError("state") || undefined,
                      pincode: shownError("pincode") || undefined,
                    }}
                    labelClass="block text-xs font-semibold text-stone-600 mb-1.5"
                    inputClass={(err) =>
                      `w-full px-4 py-3 rounded-xl border text-sm text-[#0F2942] focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20 focus:border-[#0284C7] transition-colors ${err ? "border-status-error" : "border-stone-200"}`
                    }
                  />
                </fieldset>

                {/* Save a new delivery address to the account (signed-in customers, off by default) */}
                {currentUser && selectedAddressId === "new" && savedAddresses.length < maxAddresses && (
                  <label className="flex items-center gap-2.5 min-h-[44px] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={saveNewAddress}
                      onChange={(e) => setSaveNewAddress(e.target.checked)}
                      className="w-4 h-4 accent-[#0284C7] shrink-0"
                    />
                    <span className="text-sm text-stone-600">{t("ck.saveAddr")}</span>
                  </label>
                )}

                {/* Optional account: guests can check out without one */}
                {!currentUser && authMode === "register" && (
                  <div className="pt-2 border-t border-stone-150">
                    <label className="flex items-start gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={createAccount}
                        onChange={(e) => setCreateAccount(e.target.checked)}
                        className="mt-0.5 w-4 h-4 accent-[#0284C7]"
                        data-testid="ck-create-account"
                      />
                      <span className="text-sm text-stone-700">
                        {t("ck.createAccountLabel")}
                        <span className="block text-xs text-stone-500 mt-0.5">{t("ck.createAccountOpt")}</span>
                      </span>
                    </label>
                    {createAccount && (
                      <div className="mt-3">
                        <label htmlFor="ck-password" className="block text-xs font-semibold text-stone-600 mb-1.5">
                          {t("ck.createPw")} <span className="text-red-400" aria-hidden="true">*</span>
                        </label>
                        <div className="relative">
                          <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-stone-400" />
                          <input
                            id="ck-password"
                            type={showPassword ? "text" : "password"}
                            autoComplete="new-password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            onBlur={() => touch("password")}
                            aria-invalid={Boolean(shownError("password"))}
                            aria-describedby={shownError("password") ? "ck-password-err ck-password-help" : "ck-password-help"}
                            className="w-full pl-10 pr-12 py-3 rounded-xl border border-stone-200 text-sm text-[#0F2942] focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20 focus:border-[#0284C7]"
                            placeholder={t("ck.createPwPh")}
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword(!showPassword)}
                            aria-label={showPassword ? t("ck.hidePw") : t("ck.showPw")}
                            aria-pressed={showPassword}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-500 hover:text-stone-700 p-1"
                          >
                            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                        <FieldError id="ck-password-err" message={shownError("password")} />
                        <p id="ck-password-help" className="text-xs text-stone-500 mt-1">
                          {t("ck.pwHelp")}
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {/* Same as delivery checkbox */}
                <label className="flex items-center gap-2.5 cursor-pointer group">
                  <div
                    className={`w-5 h-5 rounded flex items-center justify-center border-2 transition-colors ${
                      sameAsDelivery
                        ? "bg-[#0284C7] border-[#0284C7]"
                        : "border-stone-300 bg-white group-hover:border-stone-400"
                    }`}
                  >
                    {sameAsDelivery && (
                      <Check className="w-3.5 h-3.5 text-white" strokeWidth={3} />
                    )}
                  </div>
                  <span className="text-sm text-stone-600">
                    {t("ck.billingSame")}
                  </span>
                </label>
              </div>
            </div>
            {/* ── Gift option (optional) ── */}
            <div className="bg-white rounded-2xl border border-stone-100 shadow-card p-6 sm:p-8">
              <label htmlFor="ck-gift" className="flex items-center gap-3 cursor-pointer min-h-[44px]">
                <input
                  id="ck-gift"
                  type="checkbox"
                  checked={isGift}
                  onChange={(e) => setIsGift(e.target.checked)}
                  className="w-5 h-5 rounded border-stone-300 accent-[#0284C7] cursor-pointer shrink-0"
                />
                <span className="flex items-center gap-2 font-serif text-lg font-bold text-[#0F2942]">
                  <Gift className="w-5 h-5 text-[#0284C7]" aria-hidden="true" />
                  {t("ck.giftToggle")}
                </span>
              </label>
              {isGift && (
                <div className="mt-4">
                  <label htmlFor="ck-gift-message" className="block text-xs font-semibold text-stone-700 mb-1.5">
                    {t("ck.giftMessageLabel")} <span className="font-normal text-stone-600">{t("ck.optionalParen")}</span>
                  </label>
                  <textarea
                    id="ck-gift-message"
                    value={giftMessage}
                    onChange={(e) => setGiftMessage(e.target.value.slice(0, GIFT_MESSAGE_MAX))}
                    maxLength={GIFT_MESSAGE_MAX}
                    rows={3}
                    aria-describedby="ck-gift-hint ck-gift-count"
                    className="w-full px-4 py-3 rounded-xl border border-stone-200 text-sm text-[#0F2942] focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20 focus:border-[#0284C7] transition-colors"
                  />
                  <div className="flex items-start justify-between gap-3 mt-1">
                    <p id="ck-gift-hint" className="text-xs text-stone-600">{t("ck.giftHint")}</p>
                    <p id="ck-gift-count" className="text-xs text-stone-600 shrink-0" aria-live="off">
                      {giftMessage.length}/{GIFT_MESSAGE_MAX}
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* ── Payment Method ── */}
            <div className="bg-white rounded-2xl border border-stone-100 shadow-card p-6 sm:p-8">
              <div className="flex items-center gap-3 mb-1">
                <div className="w-9 h-9 rounded-xl bg-[#E0F2FE] text-[#0284C7] flex items-center justify-center">
                  <CreditCard className="w-4.5 h-4.5" />
                </div>
                <div>
                  <h2 className="font-serif text-lg font-bold text-[#0F2942]">
                    {t("ck.payMethodTitle")}
                  </h2>
                  <p className="text-xs text-stone-500">
                    {t("ck.payMethodSub")}
                  </p>
                </div>
              </div>

              <div className="mt-5 space-y-3" role="radiogroup" aria-label="Payment method">
                {PAYMENT_METHODS.map((method) => {
                  const isSelected = selectedPayment === method.id;
                  return (
                    <button
                      key={method.id}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      onClick={() => {
                        setSelectedPayment(method.id);
                        if (payError && payError.kind !== "captured") setPayError(null);
                      }}
                      className={`w-full text-left rounded-xl border-2 px-4 sm:px-5 py-4 transition-[border-color,background-color,box-shadow] duration-fast ease-standard disabled:opacity-60 disabled:cursor-not-allowed ${
                        isSelected
                          ? "border-[#0284C7] bg-[#E0F2FE]/50 ring-4 ring-[#0284C7]/10 shadow-sm"
                          : "border-stone-200 bg-white hover:border-stone-300 hover:bg-stone-50/50"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          {/* Radio circle */}
                          <div
                            className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                              isSelected
                                ? "border-[#0284C7] bg-[#0284C7]"
                                : "border-stone-300"
                            }`}
                          >
                            {isSelected && (
                              <Check className="w-3 h-3 text-white animate-pop" strokeWidth={3.5} aria-hidden="true" />
                            )}
                          </div>

                          {/* Icon */}
                          <div
                            className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                              isSelected
                                ? "bg-[#0284C7] text-white"
                                : "bg-stone-100 text-stone-500"
                            }`}
                          >
                            <method.icon className="w-4.5 h-4.5" />
                          </div>

                          {/* Text */}
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-sm text-[#0F2942]">
                                {tm(method.title)}
                              </span>
                              {method.recommended && (
                                <span className="px-2 py-0.5 rounded-full bg-[#0284C7] text-white text-xs font-bold uppercase tracking-wider">
                                  {t("pay.recommended")}
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-stone-500 mt-0.5">
                              {tm(method.subtitle)}
                            </p>
                          </div>
                        </div>

                        {/* Payment badges */}
                        <div className="hidden sm:flex items-center gap-1.5 shrink-0">
                          {method.badges.map((badge) => (
                            <span
                              key={badge.label}
                              className={`px-2 py-1 rounded-md border text-xs font-bold ${badge.bg} ${badge.text} ${badge.border}`}
                            >
                              {tm(badge.label)}
                            </span>
                          ))}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            </fieldset>
          </div>

          {/* ═══════ RIGHT COLUMN – Order Summary ═══════ */}
          <div className="lg:col-span-5">
            <div className="bg-white rounded-2xl border border-stone-100 shadow-card p-6 sm:p-8 lg:sticky lg:top-28 space-y-5">
              {/* Title */}
              <div className="flex items-center gap-3 mb-1">
                <div className="w-9 h-9 rounded-xl bg-[#E0F2FE] text-[#0284C7] flex items-center justify-center">
                  <ShoppingBag className="w-4.5 h-4.5" />
                </div>
                <div>
                  <h2 className="font-serif text-lg font-bold text-[#0F2942]">
                    {t("ck.summary")}
                  </h2>
                  <p className="text-xs text-stone-500">
                    {t(itemCount === 1 ? "ck.itemsInCart" : "ck.itemsInCartN", { n: itemCount })}
                  </p>
                </div>
              </div>

              {/* Items list */}
              <div className="divide-y divide-stone-100">
                {orderItems.map((item) => (
                  <div key={item.key || item.id} className="flex items-center gap-3 py-4">
                    <div className="relative w-16 h-16 rounded-xl overflow-hidden bg-cream-50 border border-stone-100 shrink-0">
                      <Image
                        src={item.image}
                        alt={shownNames.get(item.id) || item.name}
                        fill
                        className="object-cover"
                        sizes="64px"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-serif font-bold text-sm text-[#0F2942] truncate">
                        {shownNames.get(item.id) || item.name}
                      </p>
                      <p className="text-xs text-stone-500">{item.weight}</p>
                    </div>
                    <div className="flex flex-col items-end gap-1.5">
                      <Money value={item.price * item.quantity} className="font-bold text-sm text-[#0F2942]" />
                      <QuantityStepper
                        quantity={item.quantity}
                        stock={item.stock}
                        name={shownNames.get(item.id) || item.name}
                        disabled={submitting}
                        onChange={(q) => updateQuantity(item.id, q, item.weight)}
                        onRemove={() => removeWithUndo(item.id, item.weight)}
                      />
                    </div>
                  </div>
                ))}
              </div>

              {/* Promo / Coupon Code Input */}
              <div className="border-t border-stone-100 pt-4">
                <label className="block text-xs font-semibold text-stone-600 mb-1.5">
                  {t("ck.haveCoupon")}
                </label>
                {appliedCoupon ? (
                  <div className="flex items-center justify-between bg-brand-primaryLight border border-brand-cream200 rounded-xl px-3.5 py-2.5">
                    <p className="text-xs font-semibold text-brand-primaryDark flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-brand-primary shrink-0" />
                      {t("ck.couponApplied", { code: appliedCoupon.toUpperCase(), amount: discount })}
                    </p>
                    <button
                      type="button"
                      onClick={handleRemoveCoupon}
                      disabled={submitting}
                      className="min-h-[44px] px-2 text-xs font-bold text-red-600 hover:text-red-700 underline cursor-pointer shrink-0 ml-2 disabled:opacity-50"
                    >
                      {t("ck.remove")}
                    </button>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <Tag className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-stone-400" />
                      <input
                        type="text"
                        placeholder={t("ck.couponPh")}
                        aria-label={t("ck.couponAria")}
                        disabled={submitting}
                        value={couponCode}
                        onChange={(e) => {
                          setCouponCode(e.target.value.toUpperCase());
                          setCouponError("");
                        }}
                        className="w-full pl-9 pr-3 py-2.5 min-h-[44px] text-xs font-mono font-bold uppercase rounded-xl border border-stone-200 bg-stone-50 focus:outline-none focus:border-[#0284C7] focus:bg-white"
                      />
                    </div>
                    <Button
                      onClick={() => handleApplyCoupon()}
                      disabled={submitting || !couponCode.trim()}
                      state={validatingCoupon ? "loading" : "idle"}
                      loadingLabel={t("ck.checking")}
                      className="shrink-0 text-xs"
                    >
                      {t("ck.apply")}
                    </Button>
                  </div>
                )}
                {couponError && (
                  <p role="alert" className="text-xs text-red-600 font-medium mt-1.5 flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" /> {couponError}
                  </p>
                )}
              </div>

              {/* Totals */}
              <div className="border-t border-stone-100 pt-4 space-y-2.5 text-sm">
                <div className="flex justify-between text-stone-600">
                  <span>{t("ck.subtotal")}</span>
                  <Money value={calcSubtotal} className="font-semibold text-[#0F2942]" />
                </div>
                <div className="flex justify-between text-stone-600">
                  <span>{t("ck.deliveryCharges")}</span>
                  <span className="font-semibold text-[#0F2942]">
                    {deliveryCharge === null ? (
                      <span className="text-stone-500 font-medium">{t("ck.notSet")}</span>
                    ) : deliveryCharge === 0 ? (
                      <span className="text-[#0284C7] font-bold">{t("ck.free")}</span>
                    ) : (
                      <Money value={deliveryCharge} />
                    )}
                  </span>
                </div>
                {discount > 0 && (
                  <div className="flex justify-between text-[#0284C7]">
                    <span className="font-semibold flex items-center gap-1">
                      <Tag className="w-3.5 h-3.5" /> {t("ck.discount")} {appliedCoupon ? `(${appliedCoupon})` : ""}
                    </span>
                    <span className="font-semibold">
                      − <Money value={discount} />
                    </span>
                  </div>
                )}
              </div>

              {/* Grand Total */}
              <div className="border-t border-stone-200 pt-4 flex justify-between items-baseline" aria-live="polite">
                <span className="font-bold text-base text-[#0F2942]">
                  {t("ck.grand")}
                </span>
                <Money value={grandTotal} className="font-bold text-3xl text-[#0F2942]" />
              </div>

              {/* Live status of the order / payment (phase-labelled; never a fake percentage) */}
              {submitting && phase !== "idle" && phase !== "confirming" && (
                <StatusRow tone="processing" title={tm(PHASE_LABEL[phase])}>
                  {phase === "razorpay" ? t("ph.bankHint") : null}
                </StatusRow>
              )}

              {!submitting && formError && <StatusRow tone="error" title={tm(formError)} />}

              {!submitting && payError?.kind === "error" && payError.code === "out_of_stock" && (
                <StatusRow
                  tone="error"
                  title={tm(payError.message)}
                  action={
                    <Button size="md" variant="secondary" onClick={goToCart}>
                      {t("ck.reviewCart")}
                    </Button>
                  }
                >
                  {t("ck.updateQty")}
                </StatusRow>
              )}

              {!submitting && payError?.kind === "error" && payError.code === "coupon_unavailable" && (
                <StatusRow
                  tone="error"
                  title={tm(payError.message)}
                  action={
                    <Button
                      size="md"
                      variant="secondary"
                      onClick={() => {
                        handleRemoveCoupon();
                        setPayError(null);
                      }}
                    >
                      {t("ck.removeCoupon")}
                    </Button>
                  }
                >
                  {t("ck.noCouponOk")}
                </StatusRow>
              )}

              {!submitting && payError?.kind === "error" && !payError.code && (
                <StatusRow
                  tone="error"
                  title={tm(payError.message)}
                  action={
                    <Button size="md" variant="secondary" onClick={handlePlaceOrder} disabled={Boolean(disabledReason)}>
                      {t("ck.retry")}
                    </Button>
                  }
                />
              )}

              {!submitting && payError?.kind === "cancelled" && (
                <StatusRow
                  tone="info"
                  title={t("ck.cancelled")}
                  action={
                    <Button size="md" variant="secondary" onClick={handlePlaceOrder} disabled={Boolean(disabledReason)}>
                      {t("ck.tryAgain")}
                    </Button>
                  }
                />
              )}

              {!submitting && payError?.kind === "failed" && (
                <div className="flex flex-col items-center gap-2">
                  <PaymentFailedIllustration size="sm" />
                  <StatusRow
                    tone="error"
                    className="w-full"
                    title={tm(payError.message)}
                    action={
                      <Button size="md" variant="secondary" onClick={handlePlaceOrder} disabled={Boolean(disabledReason)}>
                        {t("ck.retry")}
                      </Button>
                    }
                  />
                </div>
              )}

              {payError?.kind === "captured" && (
                <div className="flex flex-col items-center gap-3">
                  <PaymentPendingIllustration size="sm" />
                  <StatusRow tone="warning" className="w-full" title={t("ck.capturedTitle")}>
                    {payError.message}
                  </StatusRow>
                  {recovery === "checking" && (
                    <StatusRow tone="processing" className="w-full" title={t("ck.checkingTitle")}>
                      {t("ck.checkingFor", { time: formatElapsed(recoveryElapsed) })}
                    </StatusRow>
                  )}
                  {recovery === "paused" && (
                    <StatusRow tone="info" className="w-full" title={t("ck.pausedTitle")} />
                  )}
                  {recovery === "gave_up" && (
                    <StatusRow
                      tone="info"
                      className="w-full"
                      title={t("ck.notConfirmed")}
                      action={
                        razorpayOrderId ? (
                          <Button size="md" variant="secondary" onClick={() => setRecoveryRun((n) => n + 1)}>
                            {t("ck.checkAgain")}
                          </Button>
                        ) : undefined
                      }
                    >
                      {t("ck.gaveUp")}
                    </StatusRow>
                  )}
                  <div className="flex flex-col sm:flex-row gap-2 w-full">
                    <ButtonLink href="/account" fullWidth>
                      {t("ck.viewOrders")}
                    </ButtonLink>
                    <ButtonLink href="/contact" variant="secondary" fullWidth>
                      {t("ck.contactUs")}
                    </ButtonLink>
                  </div>
                </div>
              )}

              {/* Pay / Place Order button (hidden once a payment has been captured: never invite a second charge) */}
              {!paymentCaptured && (
                <div>
                  <Button
                    size="lg"
                    fullWidth
                    onClick={handlePlaceOrder}
                    disabled={Boolean(disabledReason)}
                    aria-describedby={disabledReason ? "place-order-reason" : undefined}
                    state={submitting ? "loading" : "idle"}
                    loadingIcon={<ParcelLoader />}
                    loadingLabel={phase !== "idle" ? tm(PHASE_LABEL[phase]) : t("ck.placingOrder")}
                    className="text-center whitespace-normal py-3 text-sm"
                    icon={
                      !currentUser ? (
                        <UserPlus className="w-4 h-4 shrink-0" aria-hidden="true" />
                      ) : selectedPayment === "cod" ? (
                        <Truck className="w-4 h-4 shrink-0" aria-hidden="true" />
                      ) : (
                        <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
                      )
                    }
                  >
                    {!currentUser && createAccount
                      ? selectedPayment === "cod"
                        ? t("ck.btnAccountCod", { amount: grandTotal.toLocaleString("en-IN") })
                        : t("ck.btnAccountPay", { amount: grandTotal.toLocaleString("en-IN") })
                      : selectedPayment === "cod"
                      ? t("ck.btnCod", { amount: grandTotal.toLocaleString("en-IN") })
                      : t("ck.btnPay", { amount: grandTotal.toLocaleString("en-IN") })}
                  </Button>
                  {disabledReason && !submitting && (
                    <p id="place-order-reason" className="text-xs text-stone-500 text-center mt-2">
                      {disabledReason}
                    </p>
                  )}
                </div>
              )}

              {/* Security notice */}
              <div className="flex items-center justify-center gap-2 text-[#736C66] text-xs">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>{t("ck.encrypted")}</span>
              </div>

              {/* Trust badges */}
              <div className="grid grid-cols-3 gap-2 pt-3 border-t border-stone-100">
                {[
                  { icon: Shield, label: t("ck.trust1") },
                  { icon: Package, label: t("ck.trust2") },
                  { icon: Mail, label: t("ck.trust3") },
                ].map(({ icon: Icon, label }) => (
                  <div
                    key={label}
                    className="flex flex-col items-center text-center p-3 rounded-xl border border-stone-100 bg-stone-50/50"
                  >
                    <div className="w-8 h-8 rounded-full bg-[#E0F2FE] text-[#0284C7] flex items-center justify-center mb-1.5">
                      <Icon className="w-4 h-4" />
                    </div>
                    <span className="text-xs font-semibold text-stone-600 whitespace-pre-line leading-tight">
                      {label}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {phase === "confirming" && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-white/85 backdrop-blur-sm px-4 animate-enter">
          <div className="w-full max-w-md">
            <StatusRow tone="processing" title={tm(PHASE_LABEL.confirming)}>
              {t("ph.keepOpen")}
            </StatusRow>
          </div>
        </div>
      )}

      <ExitIntentModal open={exitOpen} onStay={handleStay} onExit={handleExit} />
    </section>
  );
}
