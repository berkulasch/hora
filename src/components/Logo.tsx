import { StyleSheet, Text, View, ViewStyle } from 'react-native';
import { colors, typography } from '@/theme';

type Props = {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  style?: ViewStyle;
};

const sizeMap = {
  sm: { box: 32, font: 18 },
  md: { box: 48, font: 26 },
  lg: { box: 72, font: 38 },
} as const;

export function Logo({ size = 'md', showWordmark = false, style }: Props) {
  const dims = sizeMap[size];
  return (
    <View style={[styles.row, style]}>
      <View
        style={[
          styles.mark,
          { width: dims.box, height: dims.box, borderRadius: dims.box / 4 },
        ]}
      >
        <Text style={[styles.markText, { fontSize: dims.font }]}>W</Text>
        <Text style={[styles.markTextOverlay, { fontSize: dims.font * 0.7 }]}>S</Text>
      </View>
      {showWordmark ? (
        <View style={styles.wordmark}>
          <Text style={styles.wordmarkText}>WristShelf</Text>
          <Text style={styles.tagline}>TRACK · COLLECT · SHARE</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  mark: {
    backgroundColor: colors.bg,
    borderWidth: 1.5,
    borderColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  markText: {
    color: colors.gold,
    fontWeight: '800',
    letterSpacing: -1,
    position: 'absolute',
    left: '18%',
    top: '14%',
  },
  markTextOverlay: {
    color: colors.textPrimary,
    fontWeight: '700',
    letterSpacing: -1,
    position: 'absolute',
    right: '14%',
    bottom: '10%',
    opacity: 0.85,
  },
  wordmark: { gap: 2 },
  wordmarkText: {
    ...typography.heading,
    color: colors.textPrimary,
    letterSpacing: -0.4,
  },
  tagline: {
    ...typography.micro,
    color: colors.textMuted,
    letterSpacing: 2,
    fontSize: 9,
  },
});
