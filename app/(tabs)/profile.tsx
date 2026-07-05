import { Ionicons } from '@expo/vector-icons';
import { signOut } from 'firebase/auth';
import { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { TextField } from '@/components/TextField';
import { useAuth } from '@/hooks/useAuth';
import { useCollection } from '@/hooks/useCollection';
import { useWishlist } from '@/hooks/useWishlist';
import { auth } from '@/lib/firebase';
import { getUserProfile, updateUserProfile } from '@/services/user';
import { colors, radius, spacing, typography } from '@/theme';
import { UserProfile } from '@/types';

export default function ProfileScreen() {
  const { user } = useAuth();
  const { items: collection } = useCollection();
  const { items: wishlist } = useWishlist();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    getUserProfile(user.uid).then((p) => {
      if (cancelled || !p) return;
      setProfile(p);
      setDisplayName(p.displayName);
      setUsername(p.username);
    });
    return () => {
      cancelled = true;
    };
  }, [user]);

  async function handleSave() {
    if (!user) return;
    setSaving(true);
    try {
      await updateUserProfile(user.uid, {
        displayName: displayName.trim(),
        username: username.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_'),
      });
      Alert.alert('Saved', 'Your profile has been updated.');
    } catch (e) {
      Alert.alert('Error', e instanceof Error ? e.message : 'Could not save profile.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSignOut() {
    Alert.alert('Sign out?', 'You can sign back in at any time.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => signOut(auth) },
    ]);
  }

  function handleDeleteAccount() {
    Alert.alert(
      'Delete account',
      'To request account deletion, email support@wristshelf.app. Your data will be removed within 30 days.',
      [{ text: 'OK' }],
    );
  }

  const initials =
    (displayName || profile?.displayName || user?.email || 'W')
      .split(/\s|@|_/)
      .map((p) => p[0])
      .filter(Boolean)
      .slice(0, 2)
      .join('')
      .toUpperCase() || 'W';

  return (
    <Screen padded={false}>
      <ScreenHeader
        title="Profile"
        actions={[{ icon: 'settings-outline', onPress: () => {} }]}
      />

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.identity}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initials}</Text>
          </View>
          <Text style={styles.displayName} numberOfLines={1}>
            {profile?.displayName || 'New collector'}
          </Text>
          <Text style={styles.handle} numberOfLines={1}>
            @{profile?.username || 'username'}
          </Text>
        </View>

        <View style={styles.statsRow}>
          <Stat icon="grid-outline" value={collection.length} label="Watches" />
          <View style={styles.statDivider} />
          <Stat icon="heart-outline" value={wishlist.length} label="Wishlist" />
          <View style={styles.statDivider} />
          <Stat
            icon="people-outline"
            value={profile?.followersCount ?? 0}
            label="Followers"
          />
          <View style={styles.statDivider} />
          <Stat
            icon="calendar-outline"
            value={formatYear(profile?.createdAt)}
            label="Joined"
          />
        </View>

        <Section title="Edit profile">
          <TextField label="Display name" value={displayName} onChangeText={setDisplayName} />
          <TextField
            label="Username"
            value={username}
            onChangeText={setUsername}
            autoCapitalize="none"
          />
  
          <PrimaryButton label="Save changes" onPress={handleSave} loading={saving} />
        </Section>

        <Section title="Account">
          <PrimaryButton
            label="Sign out"
            onPress={handleSignOut}
            variant="secondary"
          />
          <PrimaryButton
            label="Delete account"
            onPress={handleDeleteAccount}
            variant="ghost"
          />
        </Section>
      </ScrollView>
    </Screen>
  );
}

function Stat({
  icon,
  value,
  label,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  value: number | string;
  label: string;
}) {
  return (
    <View style={styles.stat}>
      <Ionicons name={icon} size={16} color={colors.gold} />
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <View style={styles.sectionBody}>{children}</View>
    </View>
  );
}

function formatYear(ms: number | undefined): string {
  if (!ms) return '—';
  return String(new Date(ms).getFullYear());
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxxl,
    gap: spacing.xl,
  },
  identity: { alignItems: 'center', gap: spacing.xs, paddingTop: spacing.sm },
  avatar: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  avatarText: { ...typography.title, color: colors.gold, fontSize: 32, fontWeight: '800' },
  displayName: { ...typography.heading, color: colors.textPrimary },
  handle: { ...typography.caption, color: colors.textMuted },
  statsRow: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: spacing.lg,
  },
  stat: { flex: 1, alignItems: 'center', gap: spacing.xs },
  statValue: { ...typography.heading, color: colors.textPrimary },
  statLabel: { ...typography.micro, color: colors.textMuted, textTransform: 'uppercase' },
  statDivider: { width: 1, backgroundColor: colors.border, marginVertical: spacing.sm },
  section: { gap: spacing.md },
  sectionTitle: {
    ...typography.micro,
    color: colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 1,
    paddingHorizontal: spacing.xs,
  },
  sectionBody: { gap: spacing.md },
  
});
