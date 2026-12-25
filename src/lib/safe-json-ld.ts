/**
 * Serialises structured data for an inline `<script type="application/ld+json">`.
 * Plain JSON.stringify lets admin-controlled text such as `</script><script>...` break out of the tag,
 * so `<`, `>`, `&` and the JS line separators U+2028 / U+2029 are written as unicode escapes
 * (e.g. `<` becomes backslash-u003c), which is still valid JSON and parses back to the same data.
 */
const BACKSLASH = String.fromCharCode(92);
const UNSAFE_CHARS = new RegExp(
  "[" + ["<", ">", "&", String.fromCharCode(0x2028), String.fromCharCode(0x2029)].join("") + "]",
  "g"
);

export function safeJsonLd(data: unknown): string {
  return (JSON.stringify(data) ?? "null").replace(
    UNSAFE_CHARS,
    (c) => BACKSLASH + "u" + c.charCodeAt(0).toString(16).padStart(4, "0")
  );
}
