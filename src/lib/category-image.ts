/**
 * Shared, server-safe helpers for category imagery.
 * Kept out of "use client" modules so Server Components can call them.
 */
export function isAtelierImage(src?: string): boolean {
  return Boolean(src && src.startsWith("atelier:"));
}
