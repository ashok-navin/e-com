import { getProductBySlugFromDb, isProductPubliclyVisible } from "./products-store";
import { getCategoryBySlugFromDb } from "./categories-store";
import { log } from "./logger";
import { isDatabaseConfigured } from "./data-mode";

/**
 * Does a public product / category page exist? Used by middleware so unknown slugs answer with a real
 * 404 status. (The page itself streams behind a loading skeleton, so by the time it calls notFound()
 * the 200 status has already been sent.)
 *
 * Only positive answers are remembered (60 s): a newly published entry is never hidden, and a
 * removed one at most keeps rendering its normal not-found page for a minute.
 */
const known = new Map<string, number>();
const TTL_MS = 60_000;

export async function catalogEntryExists(kind: "product" | "category", slug: string): Promise<boolean> {
  // Only with a database: middleware must never depend on local JSON files (they are not bundled into
  // the middleware on serverless hosts). Without one, the page shows its own not-found view.
  if (!isDatabaseConfigured()) return true;
  const key = `${kind}:${slug}`;
  const until = known.get(key);
  if (until && until > Date.now()) return true;
  try {
    const exists =
      kind === "product"
        ? await getProductBySlugFromDb(slug).then((p) => Boolean(p && isProductPubliclyVisible(p)))
        : await getCategoryBySlugFromDb(slug).then((c) => Boolean(c && c.status !== "Unpublished"));
    if (exists) {
      if (known.size > 5000) known.clear();
      known.set(key, Date.now() + TTL_MS);
    }
    return exists;
  } catch (err) {
    // Never turn a database problem into "page not found": let the page render (and report its own error)
    log.error("catalog.existence_check_failed", err, { kind });
    return true;
  }
}
