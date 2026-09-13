import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import Constants from 'expo-constants';
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { AvatarPicker } from '@/components/AvatarPicker';
import { ConfirmSheet } from '@/components/ConfirmSheet';
import { Icon } from '@/components/Icon';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/lib/supabase';
import { deleteAccount } from '@/services/account';
import { unregisterPushToken } from '@/services/pushTokens';
import { getUserProfile, updateUserProfile } from '@/services/user';
import { colors, spacing, typography } from '@/theme';

export default function SettingsScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const [photoURL, setPhotoURL] = useState<string | undefined>(undefined);
  const [username, setUsername] = useState('');
  const [bio, setBio] = useState('');
  const [location, setLocation] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    getUserProfile(user.uid).then((p) => {
      if (cancelled || !p) return;
      setPhotoURL(p.photoURL);
      setUsername(p.username);
      setBio(p.bio ?? '');
      setLocation(p.location ?? '');
    });
    return () => {
      cancelled = true;
    };
  }, [user]);

  async function handleSave() {
    if (!user) return;
    setSaving(true);
    try {
      const cleanUsername = username.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_');
      await updateUserProfile(user.uid, {
        // Display name is no longer edited separately; posts and comments
        // snapshot it, so keep it in step with the username.
        displayName: cleanUsername,
        username: cleanUsername,
        bio: bio.trim().slice(0, 160),
        location: location.trim().slice(0, 80),
      });
      Alert.alert('Saved', 'Your profile has been updated.');
    } catch (e) {
      Alert.alert('Error', e instanceof Error ? e.message : 'Could not save profile.');
    } finally {
      setSaving(false);
    }
  }

  function handleSignOut() {
    Alert.alert('Sign out?', 'You can sign back in at any time.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign out',
        style: 'destructive',
        onPress: async () => {
          await unregisterPushToken().catch(() => {});
          await supabase.auth.signOut();
        },
      },
    ]);
  }

  async function handleDeleteAccount() {
    setConfirmDelete(false);
    setDeleting(true);
    try {
      await unregisterPushToken().catch(() => {});
      await deleteAccount();
      // The server-side user is gone, so only clear the local session; the
      // auth listener in the root layout then routes to the login screen.
      await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
    } catch (e) {
      Alert.alert('Could not delete account', e instanceof Error ? e.message : 'Try again.');
    } finally {
      setDeleting(false);
    }
  }

  const legal = (Constants.expoConfig?.extra ?? {}) as { privacyPolicyUrl?: string; termsUrl?: string };

  return (
    <Screen padded={false}>
      <View style={styles.header}>
        <Pressable
          onPress={() => router.back()}
          style={({ pressed }) => [styles.back, pressed && styles.pressed]}
          hitSlop={8}
        >
          <Icon name="chevron-back" size={22} color={colors.textPrimary} />
        </Pressable>
        <Text style={styles.title}>Settings</Text>
        <View style={styles.back} />
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Section title="Profile photo">
          {user ? (
            <AvatarPicker
              uid={user.uid}
              photoURL={photoURL}
              initials={(username || user.email || 'W').slice(0, 2).toUpperCase()}
              onChanged={setPhotoURL}
            />
          ) : null}
        </Section>

        <Section title="Edit profile">
          <TextField
            label="Username"
            value={username}
            onChangeText={setUsername}
            autoCapitalize="none"
          />
          <TextField
            label="Bio"
            value={bio}
            onChangeText={(t) => setBio(t.slice(0, 160))}
            placeholder="A short line about your collecting taste"
            multiline
          />
          <TextField
            label="Location"
            value={location}
            onChangeText={(t) => setLocation(t.slice(0, 80))}
            placeholder="City, Country"
          />
          <PrimaryButton label="Save changes" onPress={handleSave} loading={saving} />
        </Section>

        <Section title="Legal">
          <PrimaryButton
            label="Privacy policy"
            onPress={() => {
              if (legal.privacyPolicyUrl) void Linking.openURL(legal.privacyPolicyUrl);
            }}
            variant="secondary"
            disabled={!legal.privacyPolicyUrl}
          />
          <PrimaryButton
            label="Terms of use"
            onPress={() => {
              if (legal.termsUrl) void Linking.openURL(legal.termsUrl);
            }}
            variant="secondary"
            disabled={!legal.termsUrl}
          />
        </Section>

        <Section title="Account">
          <PrimaryButton label="Sign out" onPress={handleSignOut} variant="secondary" />
          <PrimaryButton
            label="Delete account"
            onPress={() => setConfirmDelete(true)}
            variant="ghost"
            loading={deleting}
          />
          <Text style={styles.deleteHint}>
            Permanently removes your profile, collection, posts, rooms and photos. This cannot be undone.
          </Text>
        </Section>

        <ConfirmSheet
          visible={confirmDelete}
          title="Delete your account?"
          message="Everything you've added to WristShelf is erased immediately and cannot be recovered."
          confirmLabel="Delete forever"
          destructive
          onConfirm={handleDeleteAccount}
          onCancel={() => setConfirmDelete(false)}
        />
      </ScrollView>
    </Screen>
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

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
  },
  back: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { ...typography.heading, color: colors.textPrimary },
  pressed: { opacity: 0.7 },
  content: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxxl,
    paddingTop: spacing.sm,
    gap: spacing.xl,
  },
  section: { gap: spacing.md },
  deleteHint: { ...typography.caption, color: colors.textMuted, textAlign: 'center' },
  sectionTitle: {
    ...typography.micro,
    color: colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 1,
    paddingHorizontal: spacing.xs,
  },
  sectionBody: { gap: spacing.md },
});
