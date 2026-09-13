import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Icon } from '@/components/Icon';
import { EmptyState } from '@/components/EmptyState';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Skeleton } from '@/components/Skeleton';
import { TextField } from '@/components/TextField';
import { useAuth } from '@/hooks/useAuth';
import { useMyRooms } from '@/hooks/useMyRooms';
import { createRoom, joinRoomByCode } from '@/services/rooms';
import { colors, radius, spacing, typography } from '@/theme';
import { Group } from '@/types';

type SheetMode = 'create' | 'join' | null;

export default function RoomsScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { rooms, loading } = useMyRooms(user?.uid);
  const [sheet, setSheet] = useState<SheetMode>(null);

  return (
    <Screen padded={false}>
      <ScreenHeader
        title="Rooms"
        actions={[
          { icon: 'enter-outline', onPress: () => setSheet('join') },
          { icon: 'add-circle-outline', onPress: () => setSheet('create') },
        ]}
      />

      {loading ? (
        <View style={styles.skeletonWrap}>
          <Skeleton height={84} />
          <Skeleton height={84} />
        </View>
      ) : (
        <FlatList
          data={rooms}
          keyExtractor={(r) => r.id}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => (
            <RoomRow
              room={item}
              isCreator={item.creatorId === user?.uid}
              onPress={() => router.push({ pathname: '/rooms/[id]', params: { id: item.id } })}
            />
          )}
          ListEmptyComponent={
            <View style={styles.empty}>
              <EmptyState
                icon="key-outline"
                title="No rooms yet"
                description="Create a room and share its code with the people you want inside, or join one with a code you've been given."
              />
              <View style={styles.emptyActions}>
                <PrimaryButton label="Join with a code" onPress={() => setSheet('join')} variant="secondary" />
                <PrimaryButton label="Create a room" onPress={() => setSheet('create')} />
              </View>
            </View>
          }
        />
      )}

      <RoomSheet
        mode={sheet}
        onClose={() => setSheet(null)}
        onDone={(id) => {
          setSheet(null);
          router.push({ pathname: '/rooms/[id]', params: { id } });
        }}
      />
    </Screen>
  );
}

function RoomRow({
  room,
  isCreator,
  onPress,
}: {
  room: Group;
  isCreator: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <View style={styles.rowIcon}>
        <Icon name="lock-closed" size={18} color={colors.gold} />
      </View>
      <View style={styles.rowBody}>
        <Text style={styles.rowTitle} numberOfLines={1}>
          {room.name}
        </Text>
        <Text style={styles.rowMeta} numberOfLines={1}>
          {room.memberCount} member{room.memberCount === 1 ? '' : 's'} · {room.postCount} post
          {room.postCount === 1 ? '' : 's'}
          {isCreator ? ' · Yours' : ''}
        </Text>
        {room.description ? (
          <Text style={styles.rowDesc} numberOfLines={2}>
            {room.description}
          </Text>
        ) : null}
      </View>
      <Icon name="chevron-forward" size={16} color={colors.textMuted} />
    </Pressable>
  );
}

function RoomSheet({
  mode,
  onClose,
  onDone,
}: {
  mode: SheetMode;
  onClose: () => void;
  onDone: (roomId: string) => void;
}) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);

  function reset() {
    setName('');
    setDescription('');
    setCode('');
  }

  // Fresh form every time the sheet opens or switches between create/join.
  useEffect(() => {
    reset();
  }, [mode]);

  async function handleSubmit() {
    setBusy(true);
    try {
      const id = mode === 'create' ? (await createRoom(name, description)).id : await joinRoomByCode(code);
      reset();
      onDone(id);
    } catch (e) {
      Alert.alert(
        mode === 'create' ? 'Could not create room' : 'Could not join room',
        e instanceof Error ? e.message : 'Try again.',
      );
    } finally {
      setBusy(false);
    }
  }

  const canSubmit = mode === 'create' ? name.trim().length > 0 : code.trim().length >= 4;

  return (
    <Modal visible={mode != null} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable style={{ flex: 1 }} onPress={onClose} />
        <View style={styles.panel}>
          <View style={styles.handle} />
          <Text style={styles.panelTitle}>{mode === 'create' ? 'New room' : 'Join a room'}</Text>
          <Text style={styles.panelHint}>
            {mode === 'create'
              ? "Only people with the room's invite code can find it."
              : 'Enter the 8-character code the room creator shared with you.'}
          </Text>

          {mode === 'create' ? (
            <>
              <TextField
                label="Room name"
                value={name}
                onChangeText={(v) => setName(v.slice(0, 60))}
                placeholder="e.g. Speedy Tuesday crew"
                autoFocus
              />
              <TextField
                label="Description (optional)"
                value={description}
                onChangeText={(v) => setDescription(v.slice(0, 200))}
                placeholder="What's this room for?"
                multiline
              />
            </>
          ) : (
            <TextField
              label="Invite code"
              value={code}
              onChangeText={(v) => setCode(v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8))}
              placeholder="ABCD2345"
              autoCapitalize="characters"
              autoCorrect={false}
              autoFocus
              style={styles.codeInput}
            />
          )}

          <View style={styles.panelActions}>
            <PrimaryButton label="Cancel" onPress={onClose} variant="ghost" />
            <PrimaryButton
              label={mode === 'create' ? 'Create room' : 'Join room'}
              onPress={handleSubmit}
              loading={busy}
              disabled={!canSubmit}
            />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  skeletonWrap: { paddingHorizontal: spacing.lg, gap: spacing.md },
  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.sm },
  empty: { alignItems: 'center', gap: spacing.lg, paddingTop: spacing.xl },
  emptyActions: { width: '100%', gap: spacing.md, paddingHorizontal: spacing.lg },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  rowIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    backgroundColor: colors.goldSubtle,
    borderWidth: 1,
    borderColor: colors.goldBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowBody: { flex: 1, gap: 2 },
  rowTitle: { ...typography.bodyStrong, color: colors.textPrimary },
  rowMeta: { ...typography.caption, color: colors.textMuted },
  rowDesc: { ...typography.caption, color: colors.textSecondary, marginTop: 2 },
  pressed: { opacity: 0.8 },
  overlay: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end' },
  panel: {
    backgroundColor: colors.bg,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
    gap: spacing.md,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.borderSubtle,
    marginBottom: spacing.xs,
  },
  panelTitle: { ...typography.heading, color: colors.textPrimary },
  panelHint: { ...typography.caption, color: colors.textMuted, marginTop: -spacing.sm },
  codeInput: { fontFamily: 'Geist_600SemiBold', letterSpacing: 4, textAlign: 'center' },
  panelActions: { gap: spacing.sm, marginTop: spacing.sm },
});
