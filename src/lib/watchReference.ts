/**
 * Watches added by the community without a known reference get a placeholder
 * like "COMM-mx8uwfkt" (see submitWatchCatalog). It keeps the catalogue row
 * unique but means nothing to people, so it is never shown.
 */
export function displayReference(reference: string | null | undefined): string | null {
  const ref = reference?.trim();
  if (!ref || /^COMM-/i.test(ref)) return null;
  return ref;
}
