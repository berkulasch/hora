import type { TextStyle } from 'react-native';
import { colors } from './colors';
import { typography } from './typography';

/**
 * The one way a watch's name is set anywhere in the app: a quiet uppercase
 * brand over a sans-serif model line. Only the scale changes by surface, so
 * a card, the Explore hero and the detail page always read as the same type.
 *
 *  sm  grid cards, rank rails, list rows
 *  lg  Explore hero carousel, shelf Showcase
 *  xl  watch detail hero
 */
export type WatchTypeSize = 'sm' | 'lg' | 'xl';

const brandBase: TextStyle = { ...typography.micro, color: colors.textMuted };
const modelBase: TextStyle = { ...typography.captionStrong, color: colors.textPrimary };

export const watchType: Record<WatchTypeSize, { brand: TextStyle; model: TextStyle }> = {
  sm: {
    brand: brandBase,
    model: modelBase,
  },
  lg: {
    brand: { ...brandBase, fontSize: 12, lineHeight: 16, color: colors.textSecondary },
    model: { ...modelBase, fontSize: 26, lineHeight: 31, letterSpacing: -0.3 },
  },
  xl: {
    brand: { ...brandBase, fontSize: 13, lineHeight: 18, color: colors.textSecondary },
    model: { ...modelBase, fontSize: 32, lineHeight: 38, letterSpacing: -0.5 },
  },
};
