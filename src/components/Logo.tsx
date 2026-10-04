import { StyleSheet, Text, View, ViewStyle } from 'react-native';
import { Aperture } from '@/components/Aperture';
import { colors, fonts, typography } from '@/theme';

type Props = {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  /** Small-caps line under the wordmark (lg only). */
  tagline?: string;
  /** Spin the aperture slowly (splash / auth screens). */
  animated?: boolean;
  style?: ViewStyle;
};

const sizeMap = {
  sm: { mark: 28, wordmark: 22 },
  md: { mark: 40, wordmark: 30 },
  lg: { mark: 64, wordmark: 46 },
} as const;

/** Brand lockup: the aperture motif above a serif wordmark. */
export function Logo({ size = 'md', showWordmark = false, tagline, animated = false, style }: Props) {
  const dims = sizeMap[size];
  return (
    <View style={[styles.stack, style]}>
      <Aperture size={dims.mark} motion={animated ? 'idle' : 'still'} />
      {showWordmark ? (
        <Text style={[styles.wordmark, { fontSize: dims.wordmark, lineHeight: dims.wordmark * 1.1 }]}>
          WristShelf
        </Text>
      ) : null}
      {showWordmark && tagline ? <Text style={styles.tagline}>{tagline}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { alignItems: 'center', gap: 14 },
  wordmark: { fontFamily: fonts.displaySemiBold, color: colors.textPrimary, letterSpacing: 0.2 },
  tagline: { ...typography.eyebrow, letterSpacing: 3.2, marginTop: -6 },
});
