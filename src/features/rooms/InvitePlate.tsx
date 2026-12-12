import * as Clipboard from 'expo-clipboard';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  interpolateColor,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { Icon } from '@/components/Icon';
import { FadeInView } from '@/components/ui/FadeInView';
import { PressableScale } from '@/components/ui/PressableScale';
import { haptics } from '@/lib/haptics';
import { colors, fonts, radius, spacing, typography } from '@/theme';

const SIGNATURE = Easing.bezier(0.4, 0, 0.2, 1);

/**
 * The room's invite code, engraved into a plate one character per cell
 * (read in two groups of four). Copy confirms in place, with the cells
 * catching the light, so it works inside sheets where toasts can't show.
 */
export function InvitePlate({ code, onShare }: { code: string; onShare: () => void }) {
  const reducedMotion = useReducedMotion();
  const [copied, setCopied] = useState(false);
  const flash = useSharedValue(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  async function copy() {
    await Clipboard.setStringAsync(code);
    haptics.success();
    setCopied(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 1800);
    if (!reducedMotion) {
      flash.set(
        withSequence(
          withTiming(1, { duration: 160, easing: Easing.out(Easing.quad) }),
          withTiming(0, { duration: 520, easing: SIGNATURE }),
        ),
      );
    }
  }

  const chars = code.padEnd(8, ' ').slice(0, 8).split('');

  return (
    <View style={styles.plate}>
      <Text style={styles.label}>Invite code</Text>
      <View style={styles.cells} accessible accessibilityLabel={`Invite code ${code.split('').join(' ')}`}>
        {chars.map((c, i) => (
          <View key={i} style={[styles.cellWrap, i === 4 && styles.groupGap]}>
            <FadeInView index={i} variant="fade">
              <Cell char={c} flash={flash} />
            </FadeInView>
          </View>
        ))}
      </View>
      <View style={styles.actions}>
        <PlateButton
          icon={copied ? 'checkmark' : 'copy-outline'}
          label={copied ? 'Copied' : 'Copy'}
          onPress={copy}
          accessibilityLabel="Copy invite code"
        />
        <PlateButton icon="share-outline" label="Share invite" onPress={onShare} accessibilityLabel="Share invite" />
      </View>
    </View>
  );
}

function Cell({ char, flash }: { char: string; flash: ReturnType<typeof useSharedValue<number>> }) {
  const style = useAnimatedStyle(() => ({
    borderColor: interpolateColor(flash.get(), [0, 1], [colors.hairlineGold, colors.gold]),
  }));
  return (
    <Animated.View style={[styles.cell, style]}>
      <Text style={styles.char}>{char}</Text>
    </Animated.View>
  );
}

function PlateButton({
  icon,
  label,
  onPress,
  accessibilityLabel,
}: {
  icon: 'checkmark' | 'copy-outline' | 'share-outline';
  label: string;
  onPress: () => void;
  accessibilityLabel: string;
}) {
  return (
    <PressableScale
      onPress={onPress}
      scaleTo={0.96}
      style={styles.button}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
    >
      <Icon name={icon} size={16} color={colors.goldLight} />
      <Text style={styles.buttonText}>{label}</Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  plate: {
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.goldWash,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.goldBorder,
  },
  label: { ...typography.label, color: colors.textMuted, textTransform: 'uppercase' },
  cells: { flexDirection: 'row', gap: 6 },
  cellWrap: { flex: 1 },
  groupGap: { marginLeft: spacing.sm },
  cell: {
    height: 46,
    borderRadius: radius.sm,
    borderWidth: 1,
    backgroundColor: 'rgba(6, 6, 7, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  char: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 20,
    color: colors.textPrimary,
    fontVariant: ['lining-nums', 'tabular-nums'],
  },
  actions: { flexDirection: 'row', gap: spacing.sm },
  button: {
    flex: 1,
    height: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.goldBorder,
  },
  buttonText: { ...typography.captionStrong, color: colors.textPrimary },
});
