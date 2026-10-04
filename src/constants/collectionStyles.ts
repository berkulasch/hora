import type { IconName } from '@/components/Icon';
import { categorical } from '@/theme';

/** Icons a user can pick for a collection. `key` is what gets persisted. */
export const COLLECTION_ICONS: readonly { key: string; icon: IconName }[] = [
  { key: 'watch', icon: 'watch-outline' },
  { key: 'star', icon: 'star-outline' },
  { key: 'diamond', icon: 'diamond-outline' },
  { key: 'ring', icon: 'ellipse-outline' },
  { key: 'crown', icon: 'trophy-outline' },
];

/** Persisted icon key → glyph. Unknown keys fall back to the watch glyph. */
export const COLLECTION_ICON_MAP: Record<string, IconName> = Object.fromEntries(
  COLLECTION_ICONS.map(({ key, icon }) => [key, icon]),
);

export function collectionIcon(key: string | undefined): IconName {
  return (key && COLLECTION_ICON_MAP[key]) || 'watch-outline';
}

/** User-selectable collection colors (index 0 is the default). */
export const COLLECTION_COLORS = categorical;
