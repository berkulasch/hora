import { StyleSheet, Text, View, ViewStyle } from 'react-native';
import { colors, fonts, typography } from '@/theme';

type Props = {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  style?: ViewStyle;
};

const sizeMap = {
  sm: { box: 36, font: 20, wordmark: 18 },
  md: { box: 52, font: 28, wordmark: 24 },
  lg: { box: 76, font: 40, wordmark: 32 },
} as const;

export function Logo({ size = 'md', showWordmark = false, style }: Props) {
  const dims = sizeMap[size];
  return (
    <View style={[styles.row, style]}>
      <View
        style={[
          styles.mark,
          { width: dims.box, height: dims.box, borderRadius: dims.box / 5 },
        ]}
      >
        <Text style={[styles.markText, { fontSize: dims.font }]}>W</Text>
      </View>
      {showWordmark ? (
        <View style={styles.wordmark}>
          <Text style={[styles.wordmarkText, { fontSize: dims.wordmark }]}>WristShelf</Text>
          <Text style={styles.tagline}>Track · Collect · Share</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  mark: {
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  markText: {
    fontFamily: fonts.headingBold,
    color: colors.gold,
    letterSpacing: -1,
  },
  wordmark: { gap: 3 },
  wordmarkText: {
    fontFamily: fonts.headingBold,
    color: colors.textPrimary,
    letterSpacing: -0.5,
  },
  tagline: {
    ...typography.micro,
    color: colors.goldMuted,
    letterSpacing: 2.5,
    fontSize: 9,
  },
});
