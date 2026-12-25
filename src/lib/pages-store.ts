import fs from "fs";
import path from "path";
import { StaticPage } from "@/types";
import { getCollection } from "./db";
import { rethrowIfDatabaseRequired, jsonWritesAllowed } from "./data-mode";
import { log } from "./logger";

const PAGES_FILE = path.join(process.cwd(), "src", "data", "static-pages.json");

const DEFAULT_PAGES: StaticPage[] = [
  {
    id: "page-faq",
    slug: "faq",
    title: "Frequently Asked Questions",
    content: "Find quick answers about our products, orders, and wholesale enquiries.",
    faqs: [
      {
        question: "What materials are used in the Daily Eco Essentials combs?",
        answer:
          "Our Signature Magic Boxes, Homemade Bouquets, Custom Keychains, Homemade Toys, Proposal & Greeting Cards, and Chocolate Gift Hampers are all lovingly handcrafted to make every celebration unforgettable.",
      },
      {
        question: "Are the introductory offers valid across all listed combs?",
        answer:
          "Active introductory offers are displayed directly on each product page and managed through our store catalogue.",
      },
      {
        question: "How can I submit a wholesale or export enquiry?",
        answer:
          "Please visit our Wholesale & Export Enquiry page to share your company details, country, product interest, and estimated order quantity.",
      },
      {
        question: "How do I track or modify my order?",
        answer:
          "Sign in to My Account to review your order history and current status, or reach out through our Contact Us page.",
      },
    ],
    metaTitle: "FAQ | Buddy Craftwork",
    metaDescription: "Frequently asked questions about Buddy Craftwork products, ordering, and enquiries.",
    updatedAt: "2026-11-30T09:00:00.000Z",
  },
  {
    id: "page-terms",
    slug: "terms",
    title: "Terms & Conditions",
    content:
      "Placeholder Notice: These Terms & Conditions are a configurable template pending final legal review and approval by Buddy Craftwork.\n\n1. Use of Website: By accessing this website, you agree to provide accurate contact and delivery information when placing orders.\n2. Pricing & Availability: Product prices, introductory offers, and stock availability are managed dynamically and confirmed at checkout.\n3. Orders & Payment: Payments are processed securely through authorized payment partners.\n\nThis document can be edited anytime from Admin > Pages & Policies.",
    metaTitle: "Terms & Conditions | Buddy Craftwork",
    metaDescription: "Terms and conditions for using Buddy Craftwork online storefront.",
    updatedAt: "2026-11-30T09:00:00.000Z",
  },
  {
    id: "page-privacy",
    slug: "privacy",
    title: "Privacy Policy",
    content:
      "Placeholder Notice: This Privacy Policy is a configurable template pending final legal approval by Buddy Craftwork.\n\n1. Information We Collect: We collect only the contact, shipping, and order details necessary to fulfil your purchases and respond to enquiries.\n2. Communication Preferences: Marketing updates are sent only with your consent, and you may opt out at any time.\n3. Payment Security: Payment details are handled directly by our payment gateway partner; we never store raw card details.\n\nThis document can be edited anytime from Admin > Pages & Policies.",
    metaTitle: "Privacy Policy | Buddy Craftwork",
    metaDescription: "Privacy policy for Buddy Craftwork customers and visitors.",
    updatedAt: "2026-11-30T09:00:00.000Z",
  },
  {
    id: "page-shipping",
    slug: "shipping",
    title: "Shipping & Returns Policy",
    content:
      "Placeholder Notice: Shipping timelines, courier partners, and return windows are pending final client confirmation and can be updated directly from Admin > Pages & Policies.\n\n• Shipping Rates: Calculated dynamically at checkout based on active store shipping tiers.\n• Dispatch & Delivery: Orders are packed carefully and dispatched via our logistics partners.\n• Returns & Refunds: Return eligibility, inspection windows, and refund timelines will be published upon final policy confirmation.",
    metaTitle: "Shipping & Returns | Buddy Craftwork",
    metaDescription: "Shipping, delivery, and returns policy information for Buddy Craftwork.",
    updatedAt: "2026-11-30T09:00:00.000Z",
  },
];

function readPagesFile(): StaticPage[] {
  try {
    if (!fs.existsSync(PAGES_FILE)) {
      fs.mkdirSync(path.dirname(PAGES_FILE), { recursive: true });
      fs.writeFileSync(PAGES_FILE, JSON.stringify(DEFAULT_PAGES, null, 2), "utf-8");
      return DEFAULT_PAGES;
    }
    return JSON.parse(fs.readFileSync(PAGES_FILE, "utf-8") || "[]");
  } catch {
    return DEFAULT_PAGES;
  }
}

function writePagesFile(pages: StaticPage[]): void {
  if (!jsonWritesAllowed()) return;
  try {
    fs.mkdirSync(path.dirname(PAGES_FILE), { recursive: true });
    fs.writeFileSync(PAGES_FILE, JSON.stringify(pages, null, 2), "utf-8");
  } catch {}
}

export async function getStaticPagesFromDb(): Promise<StaticPage[]> {
  const col = await getCollection("static_pages");
  if (col) {
    try {
      const rows = await col.find({}).sort({ id: 1 }).toArray();
      if (rows.length > 0) {
        return rows.map((r) => ({
          id: String(r.id),
          slug: String(r.slug),
          title: String(r.title),
          content: r.content || "",
          faqs: Array.isArray(r.faqs) ? r.faqs : [],
          metaTitle: r.metaTitle || r.title,
          metaDescription: r.metaDescription || "",
          updatedAt: r.updatedAt || new Date().toISOString(),
        }));
      }
    } catch (dbErr) {
      rethrowIfDatabaseRequired(dbErr);
    }
  }
  return readPagesFile();
}

export async function getStaticPageBySlugFromDb(slug: string): Promise<StaticPage | null> {
  const clean = decodeURIComponent(slug).toLowerCase().trim();
  const pages = await getStaticPagesFromDb();
  return pages.find((p) => p.slug.toLowerCase() === clean) || DEFAULT_PAGES.find((p) => p.slug === clean) || null;
}

export async function updateStaticPageInDb(slug: string, updates: Partial<StaticPage>): Promise<StaticPage | null> {
  const pages = readPagesFile();
  const idx = pages.findIndex((p) => p.slug === slug);
  const base = idx >= 0 ? pages[idx] : DEFAULT_PAGES.find((p) => p.slug === slug);
  if (!base) return null;

  const updated: StaticPage = {
    ...base,
    ...updates,
    slug: base.slug,
    updatedAt: new Date().toISOString(),
  };

  if (idx >= 0) pages[idx] = updated;
  else pages.push(updated);
  writePagesFile(pages);

  const col = await getCollection("static_pages");
  if (col) {
    try {
      await col.updateOne(
        { slug: updated.slug },
        {
          $set: {
            id: updated.id,
            slug: updated.slug,
            title: updated.title,
            content: updated.content,
            faqs: updated.faqs || [],
            metaTitle: updated.metaTitle || updated.title,
            metaDescription: updated.metaDescription || "",
            updatedAt: updated.updatedAt,
          },
        },
        { upsert: true }
      );
    } catch (err: any) {
      rethrowIfDatabaseRequired(err);
      log.error("pages-store", err.message, { message: "updateStaticPageInDb error" });
    }
  }
  return updated;
}

