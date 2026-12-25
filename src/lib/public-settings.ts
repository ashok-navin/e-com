/**
 * Browser-side shared fetch of the public store settings, so Header/Footer/Cart
 * together make ONE request to /api/settings per page load instead of several.
 */
let pending: Promise<Record<string, any> | null> | null = null;

export function fetchPublicSettings(): Promise<Record<string, any> | null> {
  if (!pending) {
    pending = fetch("/api/settings")
      .then((res) => res.json())
      .then((data) => (data?.success && data.settings ? (data.settings as Record<string, any>) : null))
      .catch(() => {
        pending = null; // allow a retry after a network failure
        return null;
      });
  }
  return pending;
}
