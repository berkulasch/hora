import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { Aperture } from '@/components/Aperture';
import { EmptyState } from '@/components/EmptyState';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { Card } from '@/components/ui/Card';
import { useToast } from '@/components/ui/Toast';
import { useAuth } from '@/hooks/useAuth';
import { BlockedUser, fetchBlockedUsers, unblockUser } from '@/services/blocks';
import { colors, fonts, spacing } from '@/theme';

export default function BlockedUsersScreen() {
  const router = useRouter();
  const toast = useToast();
  const { user } = useAuth();
  const [list, setList] = useState<BlockedUser[] | null>(null);
  const [busyUid, setBusyUid] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    fetchBlockedUsers(user.uid)
      .then((l) => {
        if (!cancelled) setList(l);
      })
      .catch(() => {
        if (!cancelled) setList([]);
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  async function handleUnblock(target: BlockedUser) {
    if (!user) return;
    setBusyUid(target.uid);
    try {
      await unblockUser(user.uid, target.uid);
      setList((l) => (l ?? []).filter((b) => b.uid !== target.uid));
      toast.success('Unblocked', `@${target.username || target.displayName}`);
    } catch (e) {
      toast.error('Could not unblock', e instanceof Error ? e.message : undefined);
    } finally {
      setBusyUid(null);
    }
  }

  return (
    <Screen padded={false}>
      <ScreenHeader title="Blocked users" onBack={() => router.back()} />
      {list === null ? (
        <View style={styles.center}>
          <Aperture size={36} motion="loading" />
        </View>
      ) : (
        <FlatList
          data={list}
          keyExtractor={(b) => b.uid}
          contentContainerStyle={styles.list}
          ItemSeparatorComponent={() => <View style={{ height: spacing.md }} />}
          renderItem={({ item }) => (
            <Card>
              <View style={styles.row}>
                <UserAvatar uid={item.uid} name={item.displayName || item.username} size={36} />
                <Text style={styles.name} numberOfLines={1}>
                  @{item.username || item.displayName}
                </Text>
                <PrimaryButton
                  label="Unblock"
                  variant="secondary"
                  size="sm"
                  loading={busyUid === item.uid}
                  onPress={() => void handleUnblock(item)}
                />
              </View>
            </Card>
          )}
          ListEmptyComponent={
            <EmptyState
              icon="person-outline"
              title="You haven’t blocked anyone"
              description="When you block someone from their profile or a comment, they’ll show up here."
            />
          }
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  list: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.xxxl, flexGrow: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  name: { flex: 1, fontFamily: fonts.displaySemiBold, fontSize: 18, lineHeight: 22, color: colors.textPrimary },
});
