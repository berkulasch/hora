import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Dimensions, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { OrbitWatch, WatchOrbit } from '@/components/WatchOrbit';
import { useAuth } from '@/hooks/useAuth';
import { useCollection } from '@/hooks/useCollection';
import { useWishlist } from '@/hooks/useWishlist';
import { getUserProfile } from '@/services/user';
import { fetchWatchesByIds } from '@/services/watches';
import { colors, radius, spacing, typography } from '@/theme';
import { CollectionItem, UserProfile, Watch } from '@/types';

const SCREEN_WIDTH = Dimensions.get('window').width;
const MAX_ORBIT_WATCHES = 8;

function resolveItemImage(item: CollectionItem, watch: Watch | undefined): string | null {
  if (item.photos.length > 0) {
    const cover = item.coverPhotoId
      ? item.photos.find((p) => p.id === item.coverPhotoId)
      : null;
    return (cover ?? item.photos[0]).uri;
  }
  return watch?.community.communityPhotoUrl ?? null;
}

export default function ProfileScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { items: collection } = useCollection();
  const { items: wishlist } = useWishlist();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [watches, setWatches] = useState<Record<string, Watch>>({});

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    getUserProfile(user.uid).then((p) => {
      if (!cancelled && p) setProfile(p);
    });
    return () => {
      cancelled = true;
    };
  }, [user]);

  const orbitItems = useMemo(
    () => [...collection].sort((a, b) => b.addedAt - a.addedAt).slice(0, MAX_ORBIT_WATCHES),
    [collection],
  );

  useEffect(() => {
    const missing = orbitItems.map((i) => i.watchId).filter((id) => !watches[id]);
    if (missing.length === 0) return;
    let cancelled = false;
    fetchWatchesByIds(missing)
      .then((list) => {
        if (cancelled) return;
        setWatches((prev) => {
          const next = { ...prev };
          for (const w of list) next[w.id] = w;
          return next;
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [orbitItems, watches]);

  const orbitWatches = useMemo<OrbitWatch[]>(
    () =>
      orbitItems.map((item) => ({
        id: item.watchId,
        imageUri: resolveItemImage(item, watches[item.watchId]),
        brand: watches[item.watchId]?.brand ?? '',
      })),
    [orbitItems, watches],
  );

  const initials =
    (profile?.displayName || user?.email || 'W')
      .split(/\s|@|_/)
      .map((p) => p[0])
      .filter(Boolean)
      .slice(0, 2)
      .join('')
      .toUpperCase() || 'W';

  return (
    <Screen padded={false}>
      <ScreenHeader
        title="Profile"
        actions={[{ icon: 'settings-outline', onPress: () => router.push('/settings' as never) }]}
      />

      <ScrollView contentContainerStyle={styles.content}>
        {/* ── The collector's orbit ── */}
        <WatchOrbit
          watches={orbitWatches}
          avatarUri={profile?.photoURL}
          initials={initials}
          width={SCREEN_WIDTH}
          onPressWatch={(watchId) =>
            router.push({ pathname: '/watch/[id]', params: { id: watchId } })
          }
        />

        <View style={styles.identity}>
          <Text style={styles.displayName} numberOfLines={1}>
            {profile?.displayName || 'New collector'}
          </Text>
          <Text style={styles.handle} numberOfLines={1}>
            @{profile?.username || 'username'}
          </Text>
        </View>

        {collection.length === 0 && (
          <Pressable
            onPress={() => router.push('/(tabs)/explore')}
            style={({ pressed }) => [styles.emptyHint, pressed && { opacity: 0.8 }]}
          >
            <Ionicons name="planet-outline" size={16} color={colors.gold} />
            <Text style={styles.emptyHintText}>
              Add watches to set your orbit in motion
            </Text>
            <Ionicons name="chevron-forward" size={14} color={colors.textMuted} />
          </Pressable>
        )}

        <View style={styles.statsRow}>
          <Stat icon="grid-outline" value={collection.length} label="Watches" />
          <View style={styles.statDivider} />
          <Stat icon="heart-outline" value={wishlist.length} label="Wishlist" />
          <View style={styles.statDivider} />
          <Stat
            icon="people-outline"
            value={profile?.followersCount ?? 0}
            label="Followers"
          />
          <View style={styles.statDivider} />
          <Stat
            icon="calendar-outline"
            value={formatYear(profile?.createdAt)}
            label="Joined"
          />
        </View>
      </ScrollView>
    </Screen>
  );
}

function Stat({
  icon,
  value,
  label,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  value: number | string;
  label: string;
}) {
  return (
    <View style={styles.stat}>
      <Ionicons name={icon} size={16} color={colors.gold} />
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function formatYear(ms: number | undefined): string {
  if (!ms) return '—';
  return String(new Date(ms).getFullYear());
}

const styles = StyleSheet.create({
  content: {
    paddingBottom: spacing.xxxl,
    gap: spacing.lg,
  },
  identity: { alignItems: 'center', gap: spacing.xs, marginTop: -spacing.md },
  displayName: { ...typography.title, color: colors.textPrimary },
  handle: { ...typography.caption, color: colors.textMuted },
  emptyHint: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    marginHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    backgroundColor: colors.surface,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
  },
  emptyHintText: { ...typography.caption, color: colors.textSecondary },
  statsRow: {
    flexDirection: 'row',
    marginHorizontal: spacing.lg,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: spacing.lg,
  },
  stat: { flex: 1, alignItems: 'center', gap: spacing.xs },
  statValue: { ...typography.heading, color: colors.textPrimary },
  statLabel: { ...typography.micro, color: colors.textMuted, textTransform: 'uppercase' },
  statDivider: { width: 1, backgroundColor: colors.border, marginVertical: spacing.sm },
});
