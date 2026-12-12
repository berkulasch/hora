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
import { Card } from '@/components/ui/Card';
import { FadeInView } from '@/components/ui/FadeInView';
import { Sheet } from '@/components/ui/Sheet';
import { CodeInput } from '@/features/rooms/CodeInput';
import { RoomCrest } from '@/features/rooms/RoomCrest';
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
        title="Rooms"
        subtitle={
          !loading && rooms.length > 0
            ? `${rooms.length} private room${rooms.length === 1 ? '' : 's'}, by invite only`
            : undefined
        }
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
          <Skeleton height={104} borderRadius={radius.lg} />
          <Skeleton height={104} borderRadius={radius.lg} />
          <Skeleton height={104} borderRadius={radius.lg} />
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
              icon="hora-rooms"
              title="You’re not in any rooms"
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

/** A room as a card: its crest, its name, and one quiet line of facts. */
function RoomRow({
  room,
  isCreator,
  onPress,
}: {
  room: Group;
  isCreator: boolean;
  onPress: () => void;
}) {
  const facts = isCreator ? 'You host' : 'Member';
  return (
    <Card onPress={onPress} highlighted={false}>
      <View style={styles.row} accessible accessibilityRole="button" accessibilityLabel={`${room.name}, ${facts}`}>
        <RoomCrest name={room.name} photoURL={room.photoURL} host={isCreator} />
        <View style={styles.rowBody}>
          <Text style={styles.rowTitle} numberOfLines={1}>
            {room.name}
          </Text>
          <Text style={styles.rowMeta} numberOfLines={1}>
            {facts}
          </Text>
        </View>
        <Icon name="chevron-forward" size={16} color={colors.goldMuted} />
      </View>
      {room.description ? (
        <Text style={styles.rowDesc} numberOfLines={2}>
          {room.description}
        </Text>
      ) : null}
    </Card>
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
  const canSubmit = isCreate ? name.trim().length > 0 : code.trim().length === 8;

  return (
    <Sheet
      visible={mode != null}
      onClose={onClose}
      dismissible={!busy}
      title={isCreate ? 'New room' : 'Join a room'}
    >
      <Text style={styles.panelHint}>
        {isCreate
          ? "Only people with the room's invite code can find it."
          : 'Enter the 8-character code the room’s host shared with you.'}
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
          <CodeInput value={code} onChange={setCode} autoFocus />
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
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  rowBody: { flex: 1, gap: 2 },
  rowTitle: { fontFamily: fonts.displaySemiBold, fontSize: 24, lineHeight: 28, color: colors.textPrimary },
  rowMeta: { ...typography.caption, color: colors.textMuted },
  rowDesc: {
    ...typography.body,
    color: colors.textSecondary,
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderSubtle,
  },
  panelHint: { ...typography.body, color: colors.textSecondary, marginTop: -spacing.sm },
  fields: { gap: spacing.lg, marginTop: spacing.xl },
  errorRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, marginTop: spacing.lg },
  errorText: { ...typography.caption, color: colors.danger, flex: 1 },
  panelActions: { gap: spacing.sm, marginTop: spacing.xl },
});
