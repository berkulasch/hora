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
  /**
   * The brand moment: slow-turning aperture, warm glow and a serif headline.
   * Reserved for the empty Shelf; every other empty state stays plain so the
   * moment keeps its weight.
   */
  signature?: boolean;
};

/**
 * An empty space that says what fills it and how. Plain by default: a quiet
 * icon, a short headline and one line of guidance.
 */
export function EmptyState({ title, description, icon, action, signature = false }: Props) {
  return (
    <View style={[styles.container, signature && styles.containerSignature]}>
      {signature ? (
        // Glow, aperture and icon live inside the emblem's own box, so the
        // layout reserves their real size and nothing is clipped at the top.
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
      ) : icon ? (
        <Icon name={icon} size={26} color={colors.textMuted} />
      ) : null}
      <FadeInView index={1}>
        <Text style={signature ? styles.titleSignature : styles.title}>{title}</Text>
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
    paddingTop: spacing.xxl,
    paddingBottom: spacing.xl,
    gap: spacing.sm,
  },
  containerSignature: { paddingTop: spacing.xxxl, paddingBottom: spacing.xxl },
  emblem: {
    width: EMBLEM,
    height: EMBLEM,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  glow: { ...StyleSheet.absoluteFill, borderRadius: EMBLEM / 2, overflow: 'hidden', opacity: 0.8 },
  iconLayer: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  title: { ...typography.heading, color: colors.textPrimary, textAlign: 'center', marginTop: spacing.xs },
  titleSignature: { ...typography.title, color: colors.textPrimary, textAlign: 'center' },
  description: {
    ...typography.body,
    color: colors.textMuted,
    textAlign: 'center',
    maxWidth: 300,
  },
  action: { marginTop: spacing.lg, alignSelf: 'stretch' },
});
