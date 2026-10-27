/**
 * Returns the URL only if it is an absolute http(s) address, for use in href
 * attributes of links whose text comes from users or organizations. Anything
 * else (javascript:, data:, relative paths, malformed values) returns null and
 * should be shown as plain text, if at all.
 */
export function safeHttpUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const u = new URL(value.trim());
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : null;
  } catch {
    return null;
  }
}
