import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { PrimaryButton } from '@/components/PrimaryButton';
import { useAuth } from '@/hooks/useAuth';
import { followUser, isFollowing, unfollowUser } from '@/services/follow';
import { getUserProfile } from '@/services/user';
import { colors, radius, spacing, typography } from '@/theme';
import { UserProfile } from '@/types';

export default function UserProfileScreen() {
  const params = useLocalSearchParams();
  const { id } = params as { id: string };
  const router = useRouter();
  const { user } = useAuth();

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [following, setFollowing] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);

  const isSelf = Boolean(user && id === user.uid);

  useEffect(() => {
    if (isSelf) {
      router.replace('/(tabs)/profile');
    }
  }, [isSelf, router]);

  useEffect(() => {
    if (!id || isSelf) return;
    let cancelled = false;
    setLoading(true);
    getUserProfile(id)
      .then((p) => {
        if (!cancelled) setProfile(p);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id, isSelf]);

  useEffect(() => {
    if (!id || !user || isSelf) return;
    let cancelled = false;
    isFollowing(user.uid, id).then((v) => {
      if (!cancelled) setFollowing(v);
    });
    return () => {
      cancelled = true;
    };
  }, [id, user, isSelf]);

  async function toggleFollow() {
    if (!user || !profile) return;
    setFollowBusy(true);
    try {
      if (following) {
        await unfollowUser(user.uid, profile.uid);
        setFollowing(false);
      } else {
        await followUser(user.uid, profile);
        setFollowing(true);
      }
    } finally {
      setFollowBusy(false);
    }
  }

  if (isSelf) return null;

  const initials =
    (profile?.displayName || profile?.username || 'W')
      .split(/\s|@|_/)
      .map((p) => p[0])
      .filter(Boolean)
      .slice(0, 2)
      .join('')
      .toUpperCase() || 'W';

  return (
    <View style={styles.container}>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()} hitSlop={8} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={22} color={colors.textPrimary} />
        </Pressable>
        <Text style={styles.topBarTitle} numberOfLines={1}>
          {profile?.username ? `@${profile.username}` : 'Profile'}
        </Text>
        <View style={{ width: 40 }} />
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.gold} />
        </View>
      ) : !profile ? (
        <View style={styles.center}>
          <Text style={styles.notFound}>This collector could not be found.</Text>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.hero}>
            <View style={styles.avatar}>
              {profile.photoURL ? (
                <Image source={{ uri: profile.photoURL }} style={styles.avatarImage} />
              ) : (
                <Text style={styles.avatarText}>{initials}</Text>
              )}
            </View>
            <Text style={styles.displayName} numberOfLines={1}>
              {profile.displayName || 'Collector'}
            </Text>
            <Text style={styles.handle} numberOfLines={1}>
              @{profile.username || 'unknown'}
            </Text>

            {profile.location ? (
              <View style={styles.metaRow}>
                <Ionicons name="location-outline" size={14} color={colors.textMuted} />
                <Text style={styles.metaText}>{profile.location}</Text>
              </View>
            ) : null}

            {profile.bio ? <Text style={styles.bio}>{profile.bio}</Text> : null}

            {user && (
              <PrimaryButton
                label={following ? 'Following' : 'Follow'}
                variant={following ? 'secondary' : 'primary'}
                onPress={toggleFollow}
                loading={followBusy}
                style={styles.followBtn}
              />
            )}
          </View>

          <View style={styles.statsRow}>
            <Stat value={profile.followersCount ?? 0} label="Followers" />
            <View style={styles.statDivider} />
            <Stat value={profile.followingCount ?? 0} label="Following" />
          </View>
        </ScrollView>
      )}
    </View>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xxl,
    paddingBottom: spacing.sm,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topBarTitle: { ...typography.heading, color: colors.textPrimary, flex: 1, textAlign: 'center' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  notFound: { ...typography.body, color: colors.textMuted },
  content: { paddingBottom: spacing.xxxl },
  hero: { alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.lg },
  avatar: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 2,
    borderColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    marginBottom: spacing.sm,
  },
  avatarImage: { width: '100%', height: '100%' },
  avatarText: { ...typography.display, color: colors.gold, fontWeight: '700' },
  displayName: { ...typography.title, color: colors.textPrimary },
  handle: { ...typography.caption, color: colors.textMuted },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: spacing.xs },
  metaText: { ...typography.caption, color: colors.textMuted },
  bio: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  followBtn: { marginTop: spacing.lg, alignSelf: 'stretch', height: 44 },
  statsRow: {
    flexDirection: 'row',
    marginHorizontal: spacing.lg,
    marginTop: spacing.xl,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: spacing.lg,
  },
  stat: { flex: 1, alignItems: 'center', gap: 2 },
  statValue: { ...typography.heading, color: colors.textPrimary },
  statLabel: { ...typography.micro, color: colors.textMuted, textTransform: 'uppercase' },
  statDivider: { width: 1, backgroundColor: colors.border, marginVertical: spacing.sm },
});
