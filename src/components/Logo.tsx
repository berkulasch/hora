import { StyleSheet, Text, View, ViewStyle } from 'react-native';
import Svg, { Circle, Line } from 'react-native-svg';
import { colors, fonts, typography } from '@/theme';

type Props = {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  /** Small-caps line under the wordmark (lg only). */
  tagline?: string;
  style?: ViewStyle;
};

const sizeMap = {
  sm: { mark: 28, wordmark: 22 },
  md: { mark: 40, wordmark: 30 },
  lg: { mark: 64, wordmark: 46 },
} as const;

/** A gold ring with two hands set to 09:05. Doubles as the "o" in the wordmark. */
function Dial({ size }: { size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Circle cx={50} cy={50} r={44} fill="none" stroke={colors.gold} strokeWidth={9} />
      <Line x1={50} y1={50} x2={30} y2={49.1} stroke={colors.textPrimary} strokeWidth={5} strokeLinecap="round" />
      <Line x1={50} y1={50} x2={64} y2={25.8} stroke={colors.textPrimary} strokeWidth={4.4} strokeLinecap="round" />
    </Svg>
  );
}

/** Brand lockup: "Hora" with the dial standing in for the o. */
export function Logo({ size = 'md', showWordmark = false, tagline, style }: Props) {
  const dims = sizeMap[size];
  const fontSize = dims.wordmark;
  const textStyle = [styles.wordmark, { fontSize, lineHeight: fontSize * 1.1 }];
  return (
    <View style={[styles.stack, style]}>
      {showWordmark ? (
        <View style={styles.row} accessibilityRole="image" accessibilityLabel="Hora">
          <Text style={textStyle}>H</Text>
          <View style={{ marginBottom: fontSize * 0.09, marginHorizontal: fontSize * 0.02 }}>
            <Dial size={fontSize * 0.6} />
          </View>
          <Text style={textStyle}>ra</Text>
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
  row: { flexDirection: 'row', alignItems: 'flex-end' },
  wordmark: { fontFamily: fonts.displaySemiBold, color: colors.textPrimary, letterSpacing: 0.2 },
  tagline: { ...typography.eyebrow, letterSpacing: 3.2 },
});
