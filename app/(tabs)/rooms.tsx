import { useRouter } from 'expo-router';
import { useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Icon } from '@/components/Icon';
import { EmptyState } from '@/components/EmptyState';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Skeleton } from '@/components/Skeleton';
import { TextField } from '@/components/TextField';
import { FadeInView } from '@/components/ui/FadeInView';
import { PressableScale } from '@/components/ui/PressableScale';
import { Sheet } from '@/components/ui/Sheet';
import { useAuth } from '@/hooks/useAuth';
import { useMyRooms } from '@/hooks/useMyRooms';
import { createRoom, joinRoomByCode } from '@/services/rooms';
import { colors, fonts, radius, spacing, typography } from '@/theme';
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
        eyebrow="Private circles"
        title="Rooms"
        actions={[
          { icon: 'enter-outline', onPress: () => setSheet('join'), accessibilityLabel: 'Join a room' },
          {
            icon: 'add',
            onPress: () => setSheet('create'),
            variant: 'primary',
            accessibilityLabel: 'Create a room',
          },
        ]}
      />

      {loading ? (
        <View style={styles.skeletonWrap}>
          <Skeleton height={92} borderRadius={radius.lg} />
          <Skeleton height={92} borderRadius={radius.lg} />
          <Skeleton height={92} borderRadius={radius.lg} />
        </View>
      ) : (
        <FlatList
          data={rooms}
          keyExtractor={(r) => r.id}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          renderItem={({ item, index }) => (
            <FadeInView index={index}>
              <RoomRow
                room={item}
                isCreator={item.creatorId === user?.uid}
                onPress={() => router.push({ pathname: '/rooms/[id]', params: { id: item.id } })}
              />
            </FadeInView>
          )}
          ListEmptyComponent={
            <EmptyState
              icon="key-outline"
              title="No rooms yet"
              description="Create a room and share its code with the people you want inside, or join one with a code you've been given."
              action={
                <View style={styles.emptyActions}>
                  <PrimaryButton label="Create a room" onPress={() => setSheet('create')} />
                  <PrimaryButton label="Join with a code" onPress={() => setSheet('join')} variant="secondary" />
                </View>
              }
            />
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
    <PressableScale onPress={onPress} scaleTo={0.98} style={styles.row} accessibilityRole="button">
      <View style={styles.rowIcon}>
        <Icon name="lock-closed" size={18} color={colors.gold} />
      </View>
      <View style={styles.rowBody}>
        <View style={styles.rowTitleLine}>
          <Text style={styles.rowTitle} numberOfLines={1}>
            {room.name}
          </Text>
          {isCreator ? <Text style={styles.ownerTag}>Yours</Text> : null}
        </View>
        <Text style={styles.rowMeta} numberOfLines={1}>
          {room.memberCount} member{room.memberCount === 1 ? '' : 's'} · {room.postCount} post
          {room.postCount === 1 ? '' : 's'}
        </Text>
        {room.description ? (
          <Text style={styles.rowDesc} numberOfLines={2}>
            {room.description}
          </Text>
        ) : null}
      </View>
      <Icon name="chevron-forward" size={16} color={colors.textMuted} />
    </PressableScale>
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
  // Shown inside the sheet: a toast would render beneath the modal.
  const [error, setError] = useState<string | null>(null);
  // The sheet keeps rendering while it animates out (mode is already null), so
  // remember the last open mode to avoid the copy flipping mid-dismiss.
  const [prevMode, setPrevMode] = useState<SheetMode>(mode);
  const [shownMode, setShownMode] = useState<Exclude<SheetMode, null>>(mode ?? 'create');

  function reset() {
    setName('');
    setDescription('');
    setCode('');
    setError(null);
  }

  // Fresh form every time the sheet opens or switches between create/join
  // (adjusted during render rather than in an effect).
  if (mode !== prevMode) {
    setPrevMode(mode);
    reset();
    if (mode) setShownMode(mode);
  }

  async function handleSubmit() {
    setBusy(true);
    setError(null);
    try {
      const id = mode === 'create' ? (await createRoom(name, description)).id : await joinRoomByCode(code);
      reset();
      onDone(id);
    } catch (e) {
      setError(
        `${mode === 'create' ? 'Could not create room' : 'Could not join room'}. ${
          e instanceof Error ? e.message : 'Try again.'
        }`,
      );
    } finally {
      setBusy(false);
    }
  }

  const isCreate = shownMode === 'create';
  const canSubmit = isCreate ? name.trim().length > 0 : code.trim().length >= 4;

  return (
    <Sheet
      visible={mode != null}
      onClose={onClose}
      dismissible={!busy}
      eyebrow={isCreate ? 'Invite only' : 'Invite code'}
      title={isCreate ? 'New room' : 'Join a room'}
    >
      <Text style={styles.panelHint}>
        {isCreate
          ? "Only people with the room's invite code can find it."
          : 'Enter the 8-character code the room creator shared with you.'}
      </Text>

      <View style={styles.fields}>
        {isCreate ? (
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
      </View>

      {error ? (
        <Animated.View entering={FadeInDown.duration(200)} style={styles.errorRow}>
          <Icon name="alert-circle-outline" size={16} color={colors.danger} />
          <Text style={styles.errorText}>{error}</Text>
        </Animated.View>
      ) : null}

      <View style={styles.panelActions}>
        <PrimaryButton
          label={isCreate ? 'Create room' : 'Join room'}
          onPress={handleSubmit}
          loading={busy}
          disabled={!canSubmit}
        />
        <PrimaryButton label="Cancel" onPress={onClose} variant="ghost" disabled={busy} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  skeletonWrap: { paddingHorizontal: spacing.lg, gap: spacing.md },
  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxxl, gap: spacing.md, flexGrow: 1 },
  emptyActions: { gap: spacing.md },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.lg,
  },
  rowIcon: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.goldWash,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.goldBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowBody: { flex: 1, gap: 2 },
  rowTitleLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  rowTitle: {
    flexShrink: 1,
    fontFamily: fonts.displaySemiBold,
    fontSize: 21,
    lineHeight: 25,
    color: colors.textPrimary,
  },
  ownerTag: {
    ...typography.micro,
    fontSize: 9,
    letterSpacing: 1.2,
    color: colors.gold,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.goldBorder,
    overflow: 'hidden',
  },
  rowMeta: { ...typography.caption, color: colors.textMuted },
  rowDesc: { ...typography.caption, color: colors.textSecondary, marginTop: 2 },
  panelHint: { ...typography.body, color: colors.textSecondary, marginTop: -spacing.sm },
  fields: { gap: spacing.lg, marginTop: spacing.xl },
  codeInput: { fontFamily: fonts.bodySemiBold, letterSpacing: 4, textAlign: 'center' },
  errorRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, marginTop: spacing.lg },
  errorText: { ...typography.caption, color: colors.danger, flex: 1 },
  panelActions: { gap: spacing.sm, marginTop: spacing.xl },
});
