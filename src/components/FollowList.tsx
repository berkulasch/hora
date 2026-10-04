import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { Aperture } from '@/components/Aperture';
import { Icon } from '@/components/Icon';
import { EmptyState } from '@/components/EmptyState';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Avatar } from '@/components/ui/Avatar';
import { FadeInView } from '@/components/ui/FadeInView';
import { PressableScale } from '@/components/ui/PressableScale';
import { colors, fonts, radius, spacing, typography } from '@/theme';
import { FollowingEntry } from '@/types';

type Props = {
  title: string;
  emptyTitle: string;
  emptyDescription: string;
  fetcher: () => Promise<FollowingEntry[]>;
};

const NO_ENTRIES: FollowingEntry[] = [];

export function FollowList({ title, emptyTitle, emptyDescription, fetcher }: Props) {
  const router = useRouter();
  // Result tagged with the fetcher that produced it; loading is derived.
  const [result, setResult] = useState<{ fetcher: Props['fetcher']; entries: FollowingEntry[] } | null>(null);
  const loading = result?.fetcher !== fetcher;
  const entries = loading ? NO_ENTRIES : result.entries;

  useEffect(() => {
    let cancelled = false;
    fetcher()
      .then((list) => {
        if (!cancelled) setResult({ fetcher, entries: list });
      })
      .catch(() => {
        if (!cancelled) setResult({ fetcher, entries: [] });
      });
    return () => {
      cancelled = true;
    };
  }, [fetcher]);

  return (
    <Screen padded={false}>
      <ScreenHeader eyebrow="Collectors" title={title} onBack={() => router.back()} />

      {loading ? (
        <View style={styles.center}>
          <Aperture size={36} motion="loading" />
        </View>
      ) : (
        <FlatList
          data={entries}
          keyExtractor={(e) => e.uid}
          contentContainerStyle={styles.list}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          renderItem={({ item, index }) => {
            const name = item.displayName || item.username || 'Collector';
            return (
              <FadeInView index={index}>
                <PressableScale
                  onPress={() => router.push({ pathname: '/users/[uid]', params: { uid: item.uid } })}
                  scaleTo={0.98}
                  accessibilityRole="button"
                  accessibilityLabel={name}
                  style={styles.row}
                >
                  <Avatar name={name} size={48} ring />
                  <View style={styles.meta}>
                    <Text style={styles.name} numberOfLines={1}>
                      {name}
                    </Text>
                    {item.username ? (
                      <Text style={styles.handle} numberOfLines={1}>
                        @{item.username}
                      </Text>
                    ) : null}
                  </View>
                  <Icon name="chevron-forward" size={16} color={colors.goldMuted} />
                </PressableScale>
              </FadeInView>
            );
          }}
          ListEmptyComponent={
            <EmptyState title={emptyTitle} description={emptyDescription} icon="people-outline" />
          }
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  list: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xs,
    paddingBottom: spacing.xxxl,
    flexGrow: 1,
  },
  separator: { height: spacing.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: spacing.md,
  },
  meta: { flex: 1, gap: 1 },
  name: { fontFamily: fonts.displaySemiBold, fontSize: 20, lineHeight: 24, color: colors.textPrimary },
  handle: { ...typography.caption, color: colors.textMuted },
});
