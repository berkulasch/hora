import { LinearGradient } from 'expo-linear-gradient';
import { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import { Avatar } from '@/components/ui/Avatar';
import { PressableScale } from '@/components/ui/PressableScale';
import { colors, fonts, gradients, spacing, typography } from '@/theme';

/** `label` is the plural ("Followers"); `singular` is shown when value is 1. */
export type ProfileStat = { label: string; singular?: string; value: number; onPress?: () => void };

type Props = {
  photoURL?: string | null;
  displayName?: string | null;
  username?: string | null;
  location?: string | null;
  bio?: string | null;
  joinedAt?: number;
  stats: ProfileStat[];
  onAvatarPress?: () => void;
  /** Action next to the counters (Edit profile / Follow…). */
  actions?: ReactNode;
};

const AVATAR = 76;
// Layout box for avatar + halo; everything decorative stays inside it.
const HALO = AVATAR + 24;

function formatJoined(ms: number | undefined): string | null {
  if (!ms) return null;
  return new Date(ms).toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
}

/**
 * Compact collector identity shared by your own profile and other people's:
 * ringed portrait on the left, serif name and a quiet meta line on the right,
 * then one row of counters with the primary action — about 170px tall, so
 * the tabs below are always on screen.
 */
export function ProfileHeader({
  photoURL,
  displayName,
  username,
  location,
  bio,
  joinedAt,
  stats,
  onAvatarPress,
  actions,
}: Props) {
  const name = displayName?.trim() || (username ? `@${username}` : 'Collector');
  const joined = formatJoined(joinedAt);
  const meta = [username && displayName ? `@${username}` : null, location, joined ? `Since ${joined}` : null]
    .filter(Boolean)
    .join('  ·  ');

  const avatar = (
    <View style={styles.avatarWrap}>
      {/* The halo lives inside the layout box (clipped to a circle), so it
          is never cut off by the screen edge or the scroll view's top. */}
      <View pointerEvents="none" style={styles.halo}>
        <LinearGradient
          colors={gradients.goldGlow}
          start={{ x: 0.5, y: 0.5 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      </View>
      <Avatar uri={photoURL} name={displayName || username} size={AVATAR} ring />
    </View>
  );

  return (
    <Animated.View entering={FadeIn.duration(320)} style={styles.wrap}>
      <View style={styles.identityRow}>
        {onAvatarPress ? (
          <PressableScale onPress={onAvatarPress} scaleTo={0.94} accessibilityRole="button" accessibilityLabel="Edit photo">
            {avatar}
          </PressableScale>
        ) : (
          avatar
        )}
        <View style={styles.identity}>
          <Text style={styles.name} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
            {name}
          </Text>
          {meta ? (
            <Text style={styles.meta} numberOfLines={1}>
              {meta}
            </Text>
          ) : null}
          {bio ? (
            <Text style={styles.bio} numberOfLines={2}>
              {bio}
            </Text>
          ) : null}
        </View>
      </View>

      <View style={styles.statsRow}>
        <View style={styles.stats}>
          {stats.map((s) => {
            const body = (
              <>
                <AnimatedNumber value={s.value} style={styles.statValue} />
                <Text style={styles.statLabel} numberOfLines={1}>
                  {s.value === 1 && s.singular ? s.singular : s.label}
                </Text>
              </>
            );
            return s.onPress ? (
              <PressableScale key={s.label} onPress={s.onPress} scaleTo={0.92} style={styles.stat} accessibilityRole="button">
                {body}
              </PressableScale>
            ) : (
              <View key={s.label} style={styles.stat}>
                {body}
              </View>
            );
          })}
        </View>
        {actions ? <View style={styles.action}>{actions}</View> : null}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, gap: spacing.lg },
  identityRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  avatarWrap: { width: HALO, height: HALO, alignItems: 'center', justifyContent: 'center' },
  halo: { ...StyleSheet.absoluteFill, borderRadius: HALO / 2, overflow: 'hidden' },
  identity: { flex: 1, gap: 3 },
  name: { fontFamily: fonts.displaySemiBold, fontSize: 26, lineHeight: 30, color: colors.textPrimary },
  meta: { ...typography.caption, fontSize: 12, color: colors.goldMuted },
  bio: { fontFamily: fonts.displayItalic, fontSize: 16, lineHeight: 20, color: colors.textSecondary, marginTop: 2 },

  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.hairlineGold,
  },
  stats: { flex: 1, flexDirection: 'row', gap: spacing.lg },
  stat: { gap: 1 },
  statValue: { fontFamily: fonts.displaySemiBold, fontSize: 22, lineHeight: 26, color: colors.textPrimary },
  statLabel: { ...typography.micro, fontSize: 9, letterSpacing: 1.2, color: colors.textMuted },
  action: { flexDirection: 'row', gap: spacing.sm, minWidth: 112 },
});
