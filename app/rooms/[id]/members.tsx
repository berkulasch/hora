import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { Icon } from '@/components/Icon';
import { ConfirmSheet } from '@/components/ConfirmSheet';
import { EmptyState } from '@/components/EmptyState';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Skeleton } from '@/components/Skeleton';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { FadeInView } from '@/components/ui/FadeInView';
import { PressableScale } from '@/components/ui/PressableScale';
import { useToast } from '@/components/ui/Toast';
import { useAuth } from '@/hooks/useAuth';
import { fetchRoom, listenRoomMembers, removeRoomMember } from '@/services/rooms';
import { colors, fonts, radius, spacing, typography } from '@/theme';
import { GroupMember } from '@/types';

export default function RoomMembersScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const toast = useToast();
  const [members, setMembers] = useState<GroupMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [creatorId, setCreatorId] = useState<string | null>(null);
  const [pendingRemove, setPendingRemove] = useState<GroupMember | null>(null);

  useEffect(() => {
    if (!id) return;
    fetchRoom(id).then((room) => setCreatorId(room?.creatorId ?? null));
    return listenRoomMembers(id, setMembers, setLoading);
  }, [id]);

  const isCreator = creatorId != null && creatorId === user?.uid;
  // The host first, then everyone else in the order they joined.
  const ordered = [...members].sort(
    (a, b) => Number(b.role === 'admin') - Number(a.role === 'admin') || a.joinedAt - b.joinedAt,
  );

  async function handleRemove() {
    const target = pendingRemove;
    setPendingRemove(null);
    if (!target || !id) return;
    try {
      await removeRoomMember(id, target.uid);
    } catch (e) {
      toast.error('Could not remove member', e instanceof Error ? e.message : 'Try again.');
    }
  }

  return (
    <Screen padded={false}>
      <ScreenHeader
        title="Members"
        subtitle={!loading ? `${members.length} member${members.length === 1 ? '' : 's'}` : undefined}
        onBack={() => router.back()}
      />

      {loading ? (
        <View style={styles.skeletonWrap}>
          <Skeleton height={72} borderRadius={radius.lg} />
          <Skeleton height={72} borderRadius={radius.lg} />
          <Skeleton height={72} borderRadius={radius.lg} />
        </View>
      ) : (
        <FlatList
          data={ordered}
          keyExtractor={(m) => m.uid}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          renderItem={({ item, index }) => {
            const name = item.displayName || item.username;
            const isAdmin = item.role === 'admin';
            return (
              <FadeInView index={index}>
                <View
                  style={[
                    styles.row,
                    index === 0 && styles.rowFirst,
                    index === ordered.length - 1 && styles.rowLast,
                  ]}
                >
                  <PressableScale
                    onPress={() => router.push({ pathname: '/users/[uid]', params: { uid: item.uid } })}
                    scaleTo={0.98}
                    style={styles.rowMain}
                    accessibilityRole="button"
                    accessibilityLabel={`Open ${name}'s profile`}
                  >
                    <UserAvatar uid={item.uid} name={name} size={44} ring={isAdmin} />
                    <View style={styles.rowText}>
                      <View style={styles.nameLine}>
                        <Text style={styles.name} numberOfLines={1}>
                          {name}
                        </Text>
                        {item.uid === user?.uid ? <Text style={styles.you}>you</Text> : null}
                      </View>
                      <Text style={styles.meta} numberOfLines={1}>
                        @{item.username}
                        {isAdmin ? <Text style={styles.host}>  Host</Text> : null}
                      </Text>
                    </View>
                  </PressableScale>
                  {isCreator && item.uid !== user?.uid ? (
                    <PressableScale
                      onPress={() => setPendingRemove(item)}
                      hitSlop={8}
                      scaleTo={0.9}
                      haptic="warning"
                      style={styles.removeBtn}
                      accessibilityRole="button"
                      accessibilityLabel={`Remove ${name}`}
                    >
                      <Icon name="person-remove-outline" size={17} color={colors.danger} />
                    </PressableScale>
                  ) : null}
                </View>
              </FadeInView>
            );
          }}
          ListEmptyComponent={
            <EmptyState
              icon="people-outline"
              title="Just you so far"
              description="Share the room's invite code to bring people in."
            />
          }
        />
      )}

      <ConfirmSheet
        visible={pendingRemove != null}
        title={`Remove ${pendingRemove?.displayName || pendingRemove?.username || 'this member'}?`}
        message="They'll need the invite code to rejoin."
        confirmLabel="Remove"
        destructive
        onConfirm={handleRemove}
        onCancel={() => setPendingRemove(null)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  skeletonWrap: { paddingHorizontal: spacing.lg, gap: spacing.sm },
  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxxl, flexGrow: 1 },
  // One grouped list: rows divided by hairlines, rounded only at the ends.
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    paddingRight: spacing.md,
  },
  rowFirst: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
  },
  rowLast: { borderBottomLeftRadius: radius.lg, borderBottomRightRadius: radius.lg },
  rowMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    paddingLeft: spacing.md,
  },
  rowText: { flex: 1, gap: 1 },
  nameLine: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  name: {
    flexShrink: 1,
    fontFamily: fonts.displaySemiBold,
    fontSize: 20,
    lineHeight: 24,
    color: colors.textPrimary,
  },
  you: { ...typography.caption, color: colors.textMuted },
  meta: { ...typography.caption, color: colors.textMuted },
  host: { ...typography.captionStrong, color: colors.goldLight },
  removeBtn: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: colors.dangerSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
