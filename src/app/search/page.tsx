import { redirect } from "next/navigation";

// /search?q=... is a common URL guess; search results live on /shop?q=...
export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  const { q } = await searchParams;
  const term = (Array.isArray(q) ? q[0] : q ?? "").trim();
  redirect(term ? `/shop?q=${encodeURIComponent(term)}` : "/shop");
}
