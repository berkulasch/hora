/**
 * Trims whitespace only. Dots, dashes, and slashes are left as-is since real
 * reference numbers use them (e.g. "5711/1A-010", "311.30.42.30.01.005").
 */
export function normalizeReference(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ');
}
