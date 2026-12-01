import { StyleSheet, Text, View, ViewStyle } from 'react-native';
import Svg, { Circle, Line, Rect } from 'react-native-svg';
import { colors, fonts, typography } from '@/theme';

type Props = {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  /** Small-caps line under the wordmark (lg only). */
  tagline?: string;
  style?: ViewStyle;
};

const sizeMap = {
  sm: { mark: 28, wordmark: 20 },
  md: { mark: 40, wordmark: 28 },
  lg: { mark: 64, wordmark: 40 },
} as const;

/**
 * The Hora mark ("Couronne"): a gold case seen from above, crown at 3 o'clock,
 * hands set to 09:05. Same geometry as assets/icon.png — keep them in sync.
 * Doubles as the "o" in the wordmark; `size` is the case height.
 */
function Dial({ size }: { size: number }) {
  return (
    <Svg width={size * 1.1} height={size} viewBox="0 0 110 100">
      <Circle cx={50} cy={50} r={42} fill="none" stroke={colors.gold} strokeWidth={9} />
      <Rect x={95} y={46.5} width={5.5} height={7} fill={colors.gold} />
      <Rect x={100} y={41.5} width={8.5} height={17} rx={2.2} fill={colors.gold} />
      <Line x1={50} y1={50} x2={30} y2={49.1} stroke={colors.textPrimary} strokeWidth={5} strokeLinecap="round" />
      <Line x1={50} y1={50} x2={64} y2={25.8} stroke={colors.textPrimary} strokeWidth={4.4} strokeLinecap="round" />
      <Circle cx={50} cy={50} r={3.6} fill={colors.gold} />
    </Svg>
  );
}

/**
 * Brand lockup: "H◯RA" in thin, wide-tracked Jura capitals, with the mark
 * standing in for the O. Proportions come from Jura's metrics (cap height
 * 0.633em, baseline ≈ 0.974em into a 1.2em line box).
 */
export function Logo({ size = 'md', showWordmark = false, tagline, style }: Props) {
  const dims = sizeMap[size];
  const fontSize = dims.wordmark;
  const track = fontSize * 0.34;
  const textStyle = [styles.wordmark, { fontSize, lineHeight: fontSize * 1.2 }];
  return (
    <View style={[styles.stack, style]}>
      {showWordmark ? (
        <View style={styles.row} accessibilityRole="image" accessibilityLabel="Hora">
          <Text style={[textStyle, { marginRight: track }]}>H</Text>
          {/* case diameter ≈ 1.12 × cap height, centred on the caps */}
          <View style={{ marginRight: track * 0.8, transform: [{ translateY: fontSize * 0.057 }] }}>
            <Dial size={fontSize * 0.76} />
          </View>
          <Text style={[textStyle, { marginRight: track }]}>R</Text>
          <Text style={textStyle}>A</Text>
        </View>
      ) : (
        <Dial size={dims.mark} />
      )}
      {showWordmark && tagline ? <Text style={styles.tagline}>{tagline}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { alignItems: 'center', gap: 14 },
  row: { flexDirection: 'row', alignItems: 'center' },
  wordmark: { fontFamily: fonts.brand, color: colors.textPrimary },
  tagline: { ...typography.eyebrow, letterSpacing: 3.2 },
});
