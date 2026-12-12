import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { Aperture } from '@/components/Aperture';
import { Icon, IconName } from '@/components/Icon';
import { EmptyState } from '@/components/EmptyState';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Avatar } from '@/components/ui/Avatar';
import { FadeInView } from '@/components/ui/FadeInView';
import { PressableScale } from '@/components/ui/PressableScale';
import { useAuth } from '@/hooks/useAuth';
import { useNotifications } from '@/hooks/useNotifications';
import { markAllRead } from '@/services/notifications';
import { colors, fonts, radius, spacing, typography } from '@/theme';
import { AppNotification } from '@/types';

const AVATAR_SIZE = 48;

export default function NotificationsScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { items, loading } = useNotifications(user?.uid);

  useEffect(() => {
    if (!user?.uid) return;
    // Optimistically mark everything read once the user has opened this screen.
    markAllRead(user.uid).catch(() => {});
  }, [user?.uid]);

  return (
    <Screen padded={false}>
      <ScreenHeader title="Notifications" onBack={() => router.back()} />

      {loading ? (
        <View style={styles.center}>
          <Aperture size={36} motion="loading" />
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(n) => n.id}
          contentContainerStyle={styles.list}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          renderItem={({ item, index }) => (
            <FadeInView index={index}>
              <NotificationRow
                n={item}
                onPress={() => {
                  if (item.type === 'follow') {
                    router.push({ pathname: '/users/[uid]', params: { uid: item.actorId } });
                  } else if (item.groupId) {
                    router.push({ pathname: '/rooms/[id]', params: { id: item.groupId } });
                  } else if (item.postId) {
                    // No post detail route yet; open the actor's profile as fallback.
                    router.push({ pathname: '/users/[uid]', params: { uid: item.actorId } });
                  }
                }}
              />
            </FadeInView>
          )}
          ListEmptyComponent={
            <EmptyState
              title="Nothing new"
              description="When someone follows you or joins your room, you’ll see it here."
              icon="notifications-outline"
            />
          }
        />
      )}
    </Screen>
  );
}

function NotificationRow({ n, onPress }: { n: AppNotification; onPress: () => void }) {
  const name = n.actorDisplayName || n.actorUsername || 'Someone';
  const room = n.groupName ? `"${n.groupName}"` : 'your room';
  const verb = VERBS[n.type](room);
  const icon = ICONS[n.type];
  const unread = !n.readAt;

  return (
    <PressableScale
      onPress={onPress}
      scaleTo={0.98}
      accessibilityRole="button"
      accessibilityLabel={`${name} ${verb}${unread ? ', unread' : ''}`}
      style={[styles.row, unread && styles.rowUnread]}
    >
      <View style={styles.avatarWrap}>
        <Avatar uri={n.actorPhotoURL} name={name} size={AVATAR_SIZE} ring={unread} />
        <View style={styles.badge}>
          <Icon name={icon} size={11} color={colors.textInverse} />
        </View>
      </View>

      <View style={styles.body}>
        <Text style={styles.text} numberOfLines={2}>
          <Text style={styles.name}>{name}</Text> {verb}
        </Text>
        <Text style={styles.time}>{formatRelative(n.createdAt)}</Text>
      </View>

      {unread ? <View style={styles.unreadDot} /> : null}
    </PressableScale>
  );
}

const VERBS: Record<AppNotification['type'], (room: string) => string> = {
  follow: () => 'started following you',
  like: () => 'liked your post',
  comment: () => 'commented on your post',
  room_join: (room) => `joined ${room}`,
  room_like: (room) => `liked your post in ${room}`,
  room_comment: (room) => `commented on your post in ${room}`,
};

const ICONS: Record<AppNotification['type'], IconName> = {
  follow: 'person-add',
  like: 'heart',
  comment: 'chatbubble-ellipses',
  room_join: 'enter',
  room_like: 'heart',
  room_comment: 'chatbubble-ellipses',
};

function formatRelative(ms: number): string {
  const diff = Date.now() - ms;
  const min = Math.floor(diff / 60000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr} h ago`;
  const d = Math.floor(hr / 24);
  if (d < 7) return d === 1 ? 'yesterday' : `${d} days ago`;
  return new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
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
  rowUnread: {
    backgroundColor: colors.goldWash,
    borderColor: colors.hairlineGold,
  },
  avatarWrap: { width: AVATAR_SIZE, height: AVATAR_SIZE },
  badge: {
    position: 'absolute',
    right: -3,
    bottom: -3,
    width: 20,
    height: 20,
    borderRadius: radius.pill,
    backgroundColor: colors.gold,
    borderWidth: 2,
    borderColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { flex: 1, gap: 2 },
  text: { ...typography.body, color: colors.textSecondary },
  name: { fontFamily: fonts.bodySemiBold, color: colors.textPrimary },
  time: { ...typography.caption, color: colors.textMuted },
  unreadDot: {
    width: 7,
    height: 7,
    borderRadius: radius.pill,
    backgroundColor: colors.gold,
  },
});
