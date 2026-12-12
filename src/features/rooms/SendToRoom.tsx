import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { Aperture } from '@/components/Aperture';
import { Icon } from '@/components/Icon';
import { PrimaryButton } from '@/components/PrimaryButton';
import { PressableScale } from '@/components/ui/PressableScale';
import { Sheet } from '@/components/ui/Sheet';
import { useToast } from '@/components/ui/Toast';
import { RoomCrest } from '@/features/rooms/RoomCrest';
import { useAuth } from '@/hooks/useAuth';
import { haptics } from '@/lib/haptics';
import { createRoomPost, listenMyRooms } from '@/services/rooms';
import { getUserProfile } from '@/services/user';
import { colors, fonts, radius, spacing, typography } from '@/theme';
import { watchType } from '@/theme/watchType';
import { Group, SharedWatchPhoto } from '@/types';

type SendToRoomApi = {
  /** Opens the room picker for a watch picture. */
  sendToRoom: (photo: SharedWatchPhoto) => void;
};

const SendToRoomContext = createContext<SendToRoomApi | null>(null);

export function useSendToRoom(): SendToRoomApi {
  const ctx = useContext(SendToRoomContext);
  if (!ctx) throw new Error('useSendToRoom must be used inside <SendToRoomProvider>');
  return ctx;
}

/**
 * Rooms are where collectors talk about pictures they found elsewhere in the
 * app. Any screen can hand a watch picture to `sendToRoom`; this sheet asks
 * which room, with an optional note, and posts it there.
 */
export function SendToRoomProvider({ children }: { children: ReactNode }) {
  const [photo, setPhoto] = useState<SharedWatchPhoto | null>(null);
  const [open, setOpen] = useState(false);

  const sendToRoom = useCallback((next: SharedWatchPhoto) => {
    haptics.press();
    setPhoto(next);
    setOpen(true);
  }, []);

  const api = useMemo(() => ({ sendToRoom }), [sendToRoom]);

  return (
    <SendToRoomContext.Provider value={api}>
      {children}
      <SendToRoomSheet visible={open} photo={photo} onClose={() => setOpen(false)} />
    </SendToRoomContext.Provider>
  );
}

function SendToRoomSheet({
  visible,
  photo,
  onClose,
}: {
  visible: boolean;
  photo: SharedWatchPhoto | null;
  onClose: () => void;
}) {
  const { user } = useAuth();
  const router = useRouter();
  const toast = useToast();
  const [rooms, setRooms] = useState<Group[]>([]);
  const [loading, setLoading] = useState(true);
  const [note, setNote] = useState('');
  const [sendingTo, setSendingTo] = useState<string | null>(null);

  // Reset the note whenever a new picture comes in.
  const [lastPhoto, setLastPhoto] = useState(photo);
  if (photo !== lastPhoto) {
    setLastPhoto(photo);
    setNote('');
  }

  // When the caller knows whose picture it is but not their name, look it up.
  const [fetchedName, setFetchedName] = useState<{ uid: string; username: string } | null>(null);
  const missingNameFor = photo?.ownerId && !photo.ownerUsername ? photo.ownerId : null;
  useEffect(() => {
    if (!missingNameFor || fetchedName?.uid === missingNameFor) return;
    let cancelled = false;
    getUserProfile(missingNameFor)
      .then((p) => {
        if (!cancelled && p?.username) setFetchedName({ uid: missingNameFor, username: p.username });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [missingNameFor, fetchedName?.uid]);
  const ownerName =
    photo?.ownerUsername ?? (fetchedName && fetchedName.uid === photo?.ownerId ? fetchedName.username : null);

  // Only listen while the sheet is open: the list is small and fresh enough.
  useEffect(() => {
    if (!visible || !user) return;
    return listenMyRooms(user.uid, setRooms, setLoading);
  }, [visible, user]);

  async function send(room: Group) {
    if (!user || !photo || sendingTo) return;
    setSendingTo(room.id);
    try {
      const profile = await getUserProfile(user.uid);
      if (!profile) throw new Error('Profile not found.');
      await createRoomPost(room.id, {
        authorId: user.uid,
        authorUsername: profile.username,
        authorDisplayName: profile.displayName,
        content: note,
        shared: photo,
      });
      onClose();
      toast.success(`Sent to ${room.name}`);
    } catch (e) {
      toast.error('Could not send', e instanceof Error ? e.message : 'Try again.');
    } finally {
      setSendingTo(null);
    }
  }

  const credit =
    photo?.ownerId && photo.ownerId === user?.uid
      ? 'Your picture'
      : ownerName
        ? `@${ownerName}’s picture`
        : photo?.ownerId
          ? 'A collector’s picture'
          : 'Picture from Hora';

  return (
    <Sheet visible={visible} onClose={onClose} title="Send to a room">
      {/* The picture and your message travel together, so they share one card. */}
      <View style={styles.compose}>
        {photo ? (
          <View style={styles.preview}>
            <Image source={{ uri: photo.photoUrl }} style={styles.thumb} contentFit="cover" transition={200} />
            <View style={styles.previewText}>
              <Text style={styles.label} numberOfLines={2}>
                {photo.label}
              </Text>
              <Text style={styles.credit} numberOfLines={1}>
                {credit}
              </Text>
            </View>
          </View>
        ) : null}
        <TextInput
          value={note}
          onChangeText={setNote}
          placeholder="Add a message…"
          placeholderTextColor={colors.textMuted}
          selectionColor={colors.gold}
          multiline
          maxLength={500}
          style={styles.message}
          accessibilityLabel="Message"
        />
      </View>

      <Text style={styles.sectionLabel}>Send to</Text>

      {loading && rooms.length === 0 ? (
        <View style={styles.loading}>
          <Aperture size={24} motion="loading" />
        </View>
      ) : rooms.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyText}>
            You’re not in a room yet. Create one, or join one with an invite code, and send pictures there.
          </Text>
          <PrimaryButton
            label="Go to Rooms"
            variant="secondary"
            size="sm"
            onPress={() => {
              onClose();
              router.push('/(tabs)/rooms');
            }}
          />
        </View>
      ) : (
        <View style={styles.list}>
          {rooms.map((room, i) => {
            const sending = sendingTo === room.id;
            return (
              <PressableScale
                key={room.id}
                onPress={() => void send(room)}
                disabled={sendingTo != null && !sending}
                scaleTo={0.98}
                style={[styles.room, i > 0 && styles.roomDivider]}
                accessibilityRole="button"
                accessibilityLabel={`Send to ${room.name}`}
              >
                <RoomCrest name={room.name} photoURL={room.photoURL} size={40} host={room.creatorId === user?.uid} />
                <View style={styles.roomText}>
                  <Text style={styles.roomName} numberOfLines={1}>
                    {room.name}
                  </Text>
                  <Text style={styles.roomMeta} numberOfLines={1}>
                    {room.memberCount === 1 ? '1 member' : `${room.memberCount} members`}
                  </Text>
                </View>
                {sending ? (
                  <Aperture size={18} motion="loading" />
                ) : (
                  <Icon name="send-outline" size={18} color={colors.gold} />
                )}
              </PressableScale>
            );
          })}
        </View>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  compose: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.goldBorder,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  preview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  message: {
    ...typography.body,
    color: colors.textPrimary,
    minHeight: 72,
    maxHeight: 140,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
    textAlignVertical: 'top',
  },
  sectionLabel: {
    ...typography.caption,
    color: colors.textMuted,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    marginTop: spacing.lg,
  },
  thumb: {
    width: 56,
    height: 56,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairlineGold,
  },
  previewText: { flex: 1, gap: 2 },
  label: { ...watchType.sm.model, fontSize: 17, lineHeight: 22 },
  credit: { ...typography.caption, color: colors.textSecondary },
  loading: { paddingVertical: spacing.xl, alignItems: 'center' },
  empty: { marginTop: spacing.sm, gap: spacing.md, alignItems: 'flex-start' },
  emptyText: { ...typography.body, color: colors.textSecondary },
  list: {
    marginTop: spacing.sm,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  room: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
  },
  roomDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  roomText: { flex: 1 },
  roomName: { fontFamily: fonts.displaySemiBold, fontSize: 21, lineHeight: 25, color: colors.textPrimary },
  roomMeta: { ...typography.caption, color: colors.textMuted },
});
