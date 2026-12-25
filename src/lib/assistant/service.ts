/**
 * Shopping assistant (server only). Talks to OpenAI's Chat Completions API with the store's live
 * catalogue as grounding. Conversations are not stored and their text is never logged.
 *
 * Env: OPENAI_API_KEY (required to switch it on), OPENAI_CHAT_MODEL (default below),
 * ASSISTANT_ENABLED=false to switch it off without removing the key, OPENAI_BASE_URL (optional,
 * e.g. a proxy or a local stub for testing; read by the OpenAI SDK).
 */
import OpenAI from "openai";
import type { Product } from "@/types";
import { isProductPubliclyVisible } from "@/lib/products-store";
import { buildSystemPrompt, extractProductSlugs, type ChatMessage, type ShopperContext, type StoreFacts } from "./prompt";
import { detectReplyStyle, type ReplyStyle } from "./language";
import { chatModel } from "./config";

export { isAssistantEnabled, chatModel, DEFAULT_CHAT_MODEL } from "./config";


/** What a product card in the chat needs (public storefront fields only). */
export interface AssistantProduct {
  id: string;
  slug: string;
  name: string;
  displayName?: string;
  price: number;
  mrp?: number;
  offerBadge?: string;
  image: string;
  weight: string;
  category: string;
  categorySlug: string;
  inStock: boolean;
  stock?: number;
  hasVariants: boolean;
}

export function toAssistantProduct(p: Product): AssistantProduct {
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    displayName: p.displayName,
    price: p.price,
    mrp: typeof p.mrp === "number" && p.mrp > p.price ? p.mrp : undefined,
    offerBadge: p.offerBadge,
    image: p.image,
    weight: p.weight,
    category: p.category,
    categorySlug: p.categorySlug,
    inStock: p.inStock !== false && !(typeof p.stock === "number" && p.stock <= 0),
    stock: typeof p.stock === "number" ? p.stock : undefined,
    hasVariants: (p.variants || []).length > 1,
  };
}

/** Newer reasoning models reject a custom temperature. */
function supportsTemperature(model: string): boolean {
  return !/^(o\d|gpt-5)/i.test(model);
}

export interface ReplyStream {
  style: ReplyStyle;
  /** Text pieces as the model writes them */
  chunks: AsyncIterable<string>;
  /** Product cards for the slugs found in the finished reply */
  cardsFor: (fullText: string) => AssistantProduct[];
}

export async function startReply(opts: {
  messages: ChatMessage[];
  products: Product[];
  facts: StoreFacts;
  shopper?: { viewingSlug?: string; cartSlugs?: string[] };
  client?: Pick<OpenAI, "chat">;
  signal?: AbortSignal;
}): Promise<ReplyStream> {
  const visible = opts.products.filter((p) => isProductPubliclyVisible(p));
  const bySlug = new Map(visible.map((p) => [p.slug.toLowerCase(), p]));
  const nameOf = (slug?: string) => {
    const p = slug ? bySlug.get(slug.toLowerCase()) : undefined;
    return p ? p.displayName || p.name : undefined;
  };
  const shopper: ShopperContext = {
    viewing: nameOf(opts.shopper?.viewingSlug),
    cart: (opts.shopper?.cartSlugs || []).slice(0, 20).map(nameOf).filter((n): n is string => Boolean(n)),
  };

  const style = detectReplyStyle(opts.messages.filter((m) => m.role === "user").map((m) => m.content));
  const system = buildSystemPrompt({ products: visible, facts: opts.facts, style, shopper });
  const model = chatModel();
  const client = opts.client ?? new OpenAI({ apiKey: process.env.OPENAI_API_KEY, timeout: 30_000, maxRetries: 1 });

  const stream = await client.chat.completions.create(
    {
      model,
      stream: true,
      max_completion_tokens: 600,
      ...(supportsTemperature(model) ? { temperature: 0.6 } : {}),
      messages: [{ role: "system", content: system }, ...opts.messages],
    },
    { signal: opts.signal }
  );

  async function* chunks() {
    for await (const part of stream) {
      const text = part.choices?.[0]?.delta?.content;
      if (text) yield text;
    }
  }

  return {
    style,
    chunks: chunks(),
    cardsFor: (fullText) =>
      extractProductSlugs(fullText, new Set(bySlug.keys())).map((s) => toAssistantProduct(bySlug.get(s)!)),
  };
}
