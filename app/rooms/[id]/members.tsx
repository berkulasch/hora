import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon } from '@/components/Icon';
import { ConfirmSheet } from '@/components/ConfirmSheet';
import { Screen } from '@/components/Screen';
import { Skeleton } from '@/components/Skeleton';
import { useAuth } from '@/hooks/useAuth';
import { fetchRoom, listenRoomMembers, removeRoomMember } from '@/services/rooms';
import { colors, radius, spacing, typography } from '@/theme';
import { GroupMember } from '@/types';

export default function RoomMembersScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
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

  async function handleRemove() {
    const target = pendingRemove;
    setPendingRemove(null);
    if (!target || !id) return;
    try {
      await removeRoomMember(id, target.uid);
    } catch (e) {
      Alert.alert('Could not remove member', e instanceof Error ? e.message : 'Try again.');
    }
  }

  return (
    <Screen padded={false}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={8} style={styles.headerBtn}>
          <Icon name="chevron-back" size={22} color={colors.textPrimary} />
        </Pressable>
        <Text style={styles.headerTitle}>Members</Text>
        <View style={styles.headerBtn} />
      </View>

      {loading ? (
        <View style={styles.skeletonWrap}>
          <Skeleton height={56} />
          <Skeleton height={56} />
        </View>
      ) : (
        <FlatList
          data={members}
          keyExtractor={(m) => m.uid}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => (
            <View style={styles.row}>
              <Pressable
                onPress={() => router.push({ pathname: '/users/[uid]', params: { uid: item.uid } })}
                style={styles.rowMain}
              >
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>{initialsFor(item.displayName || item.username)}</Text>
                </View>
                <View style={styles.rowText}>
                  <Text style={styles.name} numberOfLines={1}>
                    {item.displayName || item.username}
                    {item.uid === user?.uid ? ' (you)' : ''}
                  </Text>
                  <Text style={styles.meta} numberOfLines={1}>
                    @{item.username}
                    {item.role === 'admin' ? ' · Creator' : ''}
                  </Text>
                </View>
              </Pressable>
              {isCreator && item.uid !== user?.uid ? (
                <Pressable onPress={() => setPendingRemove(item)} hitSlop={8} style={styles.removeBtn}>
                  <Icon name="person-remove-outline" size={18} color={colors.danger} />
                </Pressable>
              ) : null}
            </View>
          )}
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

function initialsFor(name: string): string {
  return (
    name
      .split(/\s|@|_/)
      .map((p) => p[0])
      .filter(Boolean)
      .slice(0, 2)
      .join('')
      .toUpperCase() || 'W'
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  headerBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { ...typography.heading, color: colors.textPrimary, flex: 1, textAlign: 'center' },
  skeletonWrap: { paddingHorizontal: spacing.lg, gap: spacing.md },
  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxl },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderSubtle,
  },
  rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.goldSubtle,
    borderWidth: 1,
    borderColor: colors.goldBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontFamily: 'Geist_700Bold', fontSize: 12, color: colors.goldMuted },
  rowText: { flex: 1 },
  name: { ...typography.bodyStrong, fontSize: 14, color: colors.textPrimary },
  meta: { ...typography.caption, color: colors.textMuted },
  removeBtn: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
