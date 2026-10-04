import { LinearGradient } from 'expo-linear-gradient';
import { ReactNode } from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { PressableScale } from '@/components/ui/PressableScale';
import { colors, gradients, radius, shadows, spacing } from '@/theme';

type Props = {
  children: ReactNode;
  onPress?: () => void;
  /** Gold hairline + warm halo — for featured / highlighted content. */
  highlighted?: boolean;
  /** Remove the inner padding (e.g. when the card starts with an image). */
  flush?: boolean;
  style?: StyleProp<ViewStyle>;
};

/**
 * Standard surface: top-lit gradient, hairline border, soft deep shadow.
 * Pressable when `onPress` is given (springs via PressableScale).
 */
export function Card({ children, onPress, highlighted, flush, style }: Props) {
  const body = (
    <>
      <LinearGradient
        colors={gradients.surfaceLit}
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 1 }}
        style={[StyleSheet.absoluteFill, styles.radius]}
      />
      <View style={[!flush && styles.pad]}>{children}</View>
    </>
  );

  const cardStyle = [
    styles.card,
    shadows.md,
    highlighted && styles.highlighted,
    highlighted && shadows.gold,
    style,
  ];

  if (onPress) {
    return (
      <PressableScale onPress={onPress} scaleTo={0.98} style={cardStyle}>
        {body}
      </PressableScale>
    );
  }
  return <View style={cardStyle}>{body}</View>;
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  radius: { borderRadius: radius.lg },
  pad: { padding: spacing.lg },
  highlighted: { borderColor: colors.goldBorder },
});
