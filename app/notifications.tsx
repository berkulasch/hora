import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Icon, IconName } from '@/components/Icon';
import { EmptyState } from '@/components/EmptyState';
import { Screen } from '@/components/Screen';
import { useAuth } from '@/hooks/useAuth';
import { useNotifications } from '@/hooks/useNotifications';
import { markAllRead } from '@/services/notifications';
import { colors, radius, spacing, typography } from '@/theme';
import { AppNotification } from '@/types';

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
      <View style={styles.topBar}>
        <Pressable
          onPress={() => router.back()}
          style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
          hitSlop={8}
        >
          <Icon name="chevron-back" size={22} color={colors.textPrimary} />
        </Pressable>
        <Text style={styles.title}>Notifications</Text>
        <View style={{ width: 40 }} />
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.gold} />
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(n) => n.id}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => (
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
          )}
          ListEmptyComponent={
            <EmptyState
              title="No notifications yet"
              description="When someone follows you, joins your room, or likes or comments on your posts, it will show up here."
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
  const iconColor = colors.gold;
  const unread = !n.readAt;

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.row, unread && styles.rowUnread, pressed && styles.pressed]}
    >
      <View style={styles.avatarWrap}>
        {n.actorPhotoURL ? (
          <Image source={{ uri: n.actorPhotoURL }} style={styles.avatar} contentFit="cover" />
        ) : (
          <View style={[styles.avatar, styles.avatarFallback]}>
            <Text style={styles.avatarText}>{initials(name)}</Text>
          </View>
        )}
        <View style={styles.badge}>
          <Icon name={icon} size={11} color={iconColor} />
        </View>
      </View>

      <View style={styles.body}>
        <Text style={styles.text} numberOfLines={2}>
          <Text style={styles.name}>{name}</Text> {verb}
        </Text>
        <Text style={styles.time}>{formatRelative(n.createdAt)}</Text>
      </View>

      {unread ? <View style={styles.unreadDot} /> : null}
    </Pressable>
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

function initials(name: string): string {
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

function formatRelative(ms: number): string {
  const diff = Date.now() - ms;
  const min = Math.floor(diff / 60000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min}m`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h`;
  const d = Math.floor(hr / 24);
  if (d < 7) return `${d}d`;
  return new Date(ms).toLocaleDateString();
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { ...typography.title, color: colors.textPrimary },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  list: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md, gap: spacing.sm, flexGrow: 1 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: spacing.md,
  },
  rowUnread: {
    borderColor: colors.goldBorder,
    backgroundColor: colors.goldSubtle,
  },
  pressed: { opacity: 0.85 },
  avatarWrap: { width: 44, height: 44 },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surfaceElevated,
  },
  avatarFallback: { alignItems: 'center', justifyContent: 'center' },
  avatarText: {
    fontFamily: 'Geist_700Bold',
    fontSize: 14,
    color: colors.gold,
    letterSpacing: 0.5,
  },
  badge: {
    position: 'absolute',
    right: -4,
    bottom: -4,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.goldBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { flex: 1, gap: 2 },
  text: { ...typography.body, color: colors.textSecondary },
  name: { color: colors.textPrimary, fontFamily: 'Geist_700Bold' },
  time: { ...typography.micro, color: colors.textMuted },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.gold,
  },
});
