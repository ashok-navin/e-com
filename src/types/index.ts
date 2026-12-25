import type { ShippingAddress } from "@/lib/indian-address";
import type { OrderStatus, PaymentStatus } from "@/lib/order-lifecycle";
export interface Product {
  id: string;
  slug: string;
  name: string;
  nameTa?: string; // optional Tamil name (store owner supplied); English is the fallback
  descriptionTa?: string; // optional Tamil description
  displayName?: string; // Storefront display override (e.g. Dual Tooth Comb -> "NEEM WOOD COMB")
  sku?: string;
  weight: string;
  price: number;
  originalPrice?: number;
  mrp?: number;
  offerLabel?: string; // Client-supplied offer text e.g. "60% INTRODUCTORY OFFER @ just Rs 99"
  offerBadge?: string; // Compact pill e.g. "60% INTRODUCTORY OFFER"
  image: string;
  category: string;
  categorySlug: string;
  collectionTags?: string[]; // e.g. ["daily-eco-essentials"]
  rating: number;
  reviewCount: number;
  description: string;
  inStock: boolean;
  organicCert?: string;
  badge?: string;
  isFeatured?: boolean;
  /** Owner-set tag "Show as a gift idea" (migration 018); false/absent unless the owner ticks it */
  isGiftIdea?: boolean;
  salesCountMode?: "website" | "manual";
  manualSalesCount?: number;
  benefits?: string[];
  nutrition?: {
    calories?: string;
    protein?: string;
    fats?: string;
    shelfLife?: string;
  };
  status?: string;
  stock?: number;
  lowStockThreshold?: number;
  images?: string[];
  variants?: ProductVariant[];
  shippingAmount?: number;
  hsnCode?: string;
  metaTitle?: string;
  metaDescription?: string;
  wholesaleEligible?: boolean;
  wholesalePrice?: number;
  minOrderQty?: number;
  usageDurationDays?: number;
  resaleReminderDaysBefore?: number;
}

export interface ProductVariant {
  size: string;
  price?: number;
  mrp?: number;
  sku?: string;
}

export interface Category {
  id: string;
  slug: string;
  name: string;
  nameTa?: string;
  descriptionTa?: string;
  image: string;
  bannerImage?: string;
  description: string;
  itemCount: number;
  status?: string;
  parentId?: string | null;
  collectionLabel?: string;
  displayOrder?: number;
  menuVisible?: boolean;
  seoTitle?: string;
  seoDescription?: string;
}

export interface CartItem {
  product: Product;
  quantity: number;
  selectedWeight?: string;
}

export interface OrderItem {
  id: string;
  name: string;
  weight?: string;
  price: number;
  image?: string;
  quantity: number;
}

export interface CustomerDetails {
  fullName: string;
  email: string;
  phone: string;
  /** Single-line delivery address. For orders with `shipping` it is composed from those parts. */
  address: string;
  /** Structured delivery address (absent on orders placed before the structured checkout). */
  shipping?: ShippingAddress;
}

export interface Order {
  id: string;
  date: string;
  createdAt: number;
  customer: CustomerDetails;
  items: OrderItem[];
  subtotal: number;
  deliveryCharge: number;
  discount: number;
  totalAmount: number;
  paymentMethod: string;
  /** See src/lib/order-lifecycle.ts */
  paymentStatus: PaymentStatus;
  /** See src/lib/order-lifecycle.ts */
  status: OrderStatus;
  notes?: string;
  /** Gift order (see migration 018); the message is optional and never shows prices */
  isGift?: boolean;
  giftMessage?: string;
  customerId?: string;
  couponCode?: string;
  razorpayPaymentId?: string;
  archivedAt?: string;
  /** Shipment tracking recorded by staff (see src/lib/shipment.ts); absent until recorded */
  courierName?: string;
  trackingNumber?: string;
  trackingUrl?: string;
  /** Status history (newest last); present when loaded with history */
  history?: OrderStatusEvent[];
}

export interface OrderStatusEvent {
  fromStatus?: OrderStatus;
  toStatus: OrderStatus;
  paymentStatus?: PaymentStatus;
  note?: string;
  actor: string;
  /** Whether this row appears on the customer's tracking timeline */
  customerVisible: boolean;
  /** Whether the note text is shown to the customer (internal notes are not) */
  noteVisible?: boolean;
  /** ISO timestamp of when the change was recorded */
  at: string;
}

export interface Customer {
  id: string;
  name: string;
  email: string;
  phone?: string;
  password?: string;
  joined: string;
  createdAt: number;
  orders: number;
  spent: number;
  status: "Active" | "VIP" | "New" | "Inactive";
  address?: string;
  /** Structured default address (migration 019); absent when only the free-text `address` exists */
  addressParts?: import("@/lib/indian-address").ShippingAddress;
  avatar?: string;
  provider?: string;
}

export interface BlogPost {
  id: string;
  slug: string;
  title: string;
  excerpt?: string;
  content?: string;
  featuredImage?: string;
  author: string;
  status: "draft" | "published";
  publishedAt?: string;
  categoryId?: string;
  categoryName?: string;
  tags: string[];
  relatedProductIds: string[];
  metaTitle?: string;
  metaDescription?: string;
  createdAt: string;
  updatedAt: string;
}

export interface BlogCategory {
  id: string;
  slug: string;
  name: string;
  sortOrder: number;
}

export interface StaticPage {
  id: string;
  slug: string;
  title: string;
  content: string;
  faqs?: { question: string; answer: string }[];
  metaTitle?: string;
  metaDescription?: string;
  updatedAt: string;
}

export interface WholesaleEnquiry {
  id: string;
  name: string;
  email: string;
  phone?: string;
  company?: string;
  country?: string;
  productsInterested?: string;
  quantityRange?: string;
  /** Optional free-text quantity in the buyer's own words (migration 019) */
  quantityNote?: string;
  /** "I would like a sample" ticked; undefined on enquiries from before migration 019 */
  sampleRequested?: boolean;
  message?: string;
  status: "New" | "In Progress" | "Closed";
  createdAt: string;
}

export type AiJobStatus =
  | "pending" // legacy: source uploaded, nothing generated
  | "queued"
  | "generating"
  | "generated"
  | "approved"
  | "rejected"
  | "failed";

export interface AiImageJob {
  id: string;
  productId?: string;
  productName?: string;
  originalImageUrl: string;
  prompt: string;
  stylePreset?: string;
  generatedImageUrl?: string;
  status: AiJobStatus;
  openaiModel?: string;
  openaiRequestId?: string;
  /** Actual cost computed from the provider's token usage (USD); undefined until known */
  costUsd?: number;
  /** Token usage exactly as returned by the provider */
  usage?: Record<string, unknown>;
  /** Version of the fixed prompt wording (src/lib/ai-image-rules.ts PROMPT_VERSION) */
  promptVersion?: string;
  /** The full prompt sent to the provider */
  finalPrompt?: string;
  outputSize?: "4:3" | "1:1";
  requestedBy?: string;
  errorMessage?: string;
  approvedAt?: string;
  approvedBy?: string;
  rejectedAt?: string;
  rejectedBy?: string;
  startedAt?: string;
  finishedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface NavItem {
  id: string;
  label: string;
  href: string;
  hasDropdown: boolean;
  dropdownType?: "blog" | "megamenu" | "simple";
  isVisible: boolean;
  sortOrder: number;
}

export type NotificationCategory = "non_purchased" | "browser" | "cart" | "resale";

export interface NotificationSettings {
  whatsapp: {
    provider: "provision" | "meta_cloud" | "webhook";
    apiKey: string;
    phoneNumberId: string;
    businessAccountId: string;
    webhookUrl: string;
    floatingWhatsappNumber: string;
    floatingCallNumber: string;
    showFloatingWidgets: boolean;
    defaultGreeting: string;
  };
  nonPurchased: {
    enabled: boolean;
    delayHours: number;
    cooldownHours: number;
    template: string;
  };
  browserPush: {
    enabled: boolean;
    autoPromptLoggedIn: boolean;
    vapidPublicKey: string;
    vapidPrivateKey: string;
    welcomeTitle: string;
    welcomeBody: string;
  };
  cartAbandonment: {
    enabled: boolean;
    delayMinutes: number;
    template: string;
  };
  resaleReminder: {
    enabled: boolean;
    defaultRemindDaysBefore: number;
    template: string;
  };
}

export interface NonPurchasedEvent {
  id: string;
  customerId?: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  productId: string;
  productName: string;
  productSlug: string;
  productImage?: string;
  productPrice: number;
  viewedAt: string;
  reminderScheduledAt: string;
  reminderSentAt?: string;
  status: "pending" | "sent" | "converted" | "skipped" | "failed";
  lastError?: string;
}

export interface CartAbandonmentRecord {
  id: string;
  customerId?: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  items: {
    productId: string;
    productName: string;
    weight?: string;
    price: number;
    quantity: number;
    image?: string;
  }[];
  subtotal: number;
  updatedAt: string;
  reminderScheduledAt: string;
  reminderSentAt?: string;
  status: "active" | "sent" | "converted" | "cleared" | "failed";
  lastError?: string;
}

export interface PushSubscriptionRecord {
  id: string;
  customerId?: string;
  customerName: string;
  customerEmail?: string;
  customerPhone?: string;
  endpoint: string;
  keys?: { p256dh?: string; auth?: string };
  permission: "granted" | "denied" | "default";
  userAgent?: string;
  createdAt: string;
  lastNotifiedAt?: string;
}

export interface BrowserPushCampaign {
  id: string;
  title: string;
  body: string;
  targetUrl: string;
  audience: "all_subscribed" | "logged_in_only";
  sentCount: number;
  deliveredToCustomerIds: string[];
  mode: "live_browser" | "vapid" | "provision";
  createdAt: string;
}

export interface ResaleCycleRecord {
  id: string;
  orderId: string;
  customerId?: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  productId: string;
  productName: string;
  productSlug: string;
  productImage?: string;
  purchaseDate: string;
  usageDurationDays: number;
  remindDaysBefore: number;
  dueDate: string;
  reminderDate: string;
  reminderSentAt?: string;
  status: "scheduled" | "due" | "sent" | "reordered" | "skipped";
  lastError?: string;
}

export interface NotificationLogItem {
  id: string;
  channel: "whatsapp" | "browser_push";
  category: NotificationCategory;
  recipientName: string;
  recipientContact: string;
  productName?: string;
  messagePreview: string;
  status: "sent" | "provision_queued" | "failed";
  mode: "live" | "provision";
  waDeepLink?: string;
  errorMessage?: string;
  createdAt: string;
}
