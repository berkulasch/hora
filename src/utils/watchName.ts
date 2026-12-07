/**
 * Strips descriptive asides from an AI-produced model/collection name, e.g.
 * "Irony Chronograph (gold-tone with orange resin bracelet)" → "Irony Chronograph".
 * Those details belong in the specs, not the name: they clutter the feed and
 * make the same watch get a different name (and a duplicate catalog entry)
 * on every identification. Mirrors cleanName() in the identify-watch function.
 */
export function cleanModelName(value: string): string {
  const cleaned = value
    .replace(/\s*[([][^)\]]*[)\]]/g, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/[\s,;:–—-]+$/, '')
    .trim();
  return cleaned || value.trim();
}
