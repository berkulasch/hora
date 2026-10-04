import { LinearGradient } from 'expo-linear-gradient';
import { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Aperture } from '@/components/Aperture';
import { Icon, IconName } from '@/components/Icon';
import { FadeInView } from '@/components/ui/FadeInView';
import { colors, gradients, spacing, typography } from '@/theme';

type Props = {
  title: string;
  description?: string;
  icon?: IconName;
  /** Optional call to action rendered under the copy. */
  action?: ReactNode;
};

/**
 * Empty states get the brand's slow-turning aperture around the icon, a warm
 * glow and a serif headline — an invitation rather than an error.
 */
export function EmptyState({ title, description, icon, action }: Props) {
  return (
    <View style={styles.container}>
      {/* Glow, aperture and icon all live inside the emblem's own box, so the
          layout reserves their real size and nothing is clipped at the top. */}
      <FadeInView variant="fade" style={styles.emblem}>
        <View pointerEvents="none" style={styles.glow}>
          <LinearGradient
            colors={gradients.goldGlow}
            start={{ x: 0.5, y: 0.5 }}
            end={{ x: 0.5, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
        </View>
        <Aperture size={96} motion="idle" tint={colors.goldBorder} />
        {icon ? (
          <View pointerEvents="none" style={styles.iconLayer}>
            <Icon name={icon} size={30} color={colors.goldLight} />
          </View>
        ) : null}
      </FadeInView>
      <FadeInView index={1}>
        <Text style={styles.title}>{title}</Text>
      </FadeInView>
      {description ? (
        <FadeInView index={2}>
          <Text style={styles.description}>{description}</Text>
        </FadeInView>
      ) : null}
      {action ? (
        <FadeInView index={3} style={styles.action}>
          {action}
        </FadeInView>
      ) : null}
    </View>
  );
}

const EMBLEM = 160;

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xxl,
    paddingTop: spacing.xxxl,
    paddingBottom: spacing.xxl,
    gap: spacing.sm,
  },
  emblem: {
    width: EMBLEM,
    height: EMBLEM,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  glow: { ...StyleSheet.absoluteFill, borderRadius: EMBLEM / 2, overflow: 'hidden', opacity: 0.8 },
  iconLayer: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  title: { ...typography.title, color: colors.textPrimary, textAlign: 'center' },
  description: {
    ...typography.body,
    color: colors.textMuted,
    textAlign: 'center',
    maxWidth: 290,
  },
  action: { marginTop: spacing.lg, alignSelf: 'stretch' },
});
