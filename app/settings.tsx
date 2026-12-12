import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import Constants from 'expo-constants';
import { Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import { AvatarPicker } from '@/components/AvatarPicker';
import { ConfirmSheet } from '@/components/ConfirmSheet';
import { Icon } from '@/components/Icon';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { TextField } from '@/components/TextField';
import { Card } from '@/components/ui/Card';
import { FadeInView } from '@/components/ui/FadeInView';
import { useToast } from '@/components/ui/Toast';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/lib/supabase';
import { deleteAccount } from '@/services/account';
import { unregisterPushToken } from '@/services/pushTokens';
import { getUserProfile, updateUserProfile } from '@/services/user';
import { colors, spacing, typography } from '@/theme';
import { RowGroup, SettingsRow, SettingsSection } from '@/components/settings/SettingsRows';

export default function SettingsScreen() {
  const router = useRouter();
  const toast = useToast();
  const { user } = useAuth();
  const [photoURL, setPhotoURL] = useState<string | undefined>(undefined);
  const [username, setUsername] = useState('');
  const [savedUsername, setSavedUsername] = useState('');
  const [usernameLocked, setUsernameLocked] = useState(true);
  const [bio, setBio] = useState('');
  const [location, setLocation] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    getUserProfile(user.uid).then((p) => {
      if (cancelled || !p) return;
      setPhotoURL(p.photoURL);
      setUsername(p.username);
      setSavedUsername(p.username);
      setUsernameLocked(p.usernameLocked ?? false);
      setBio(p.bio ?? '');
      setLocation(p.location ?? '');
    });
    return () => {
      cancelled = true;
    };
  }, [user]);

  async function handleSave() {
    if (!user) return;
    const cleanUsername = username.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_');
    const changingUsername = !usernameLocked && cleanUsername !== savedUsername;
    if (changingUsername && !/^[a-z0-9_]{3,20}$/.test(cleanUsername)) {
      toast.error('Invalid username', 'Use 3–20 characters: lowercase letters, numbers and _.');
      return;
    }
    setSaving(true);
    try {
      await updateUserProfile(user.uid, {
        // Usernames are permanent once set, so they're only sent on that one
        // change. Posts and comments snapshot the display name, so it follows.
        ...(changingUsername ? { displayName: cleanUsername, username: cleanUsername } : {}),
        bio: bio.trim().slice(0, 160),
        location: location.trim().slice(0, 80),
      });
      if (changingUsername) {
        setSavedUsername(cleanUsername);
        setUsernameLocked(true);
      }
      toast.success('Saved', 'Your profile has been updated.');
    } catch (e) {
      toast.error('Could not save profile', e instanceof Error ? e.message : undefined);
    } finally {
      setSaving(false);
    }
  }

  async function handleSignOut() {
    setConfirmSignOut(false);
    setSigningOut(true);
    try {
      await unregisterPushToken().catch(() => {});
      // A global sign-out keeps the local session when the revoke request
      // fails (e.g. offline), so fall back to clearing it locally. The auth
      // listener in the root layout then routes to the login screen.
      const { error } = await supabase.auth.signOut();
      if (error) await supabase.auth.signOut({ scope: 'local' });
    } catch {
      await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
    } finally {
      setSigningOut(false);
    }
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
      toast.error('Could not delete account', e instanceof Error ? e.message : 'Try again.');
    } finally {
      setDeleting(false);
    }
  }

  const legal = (Constants.expoConfig?.extra ?? {}) as { privacyPolicyUrl?: string; termsUrl?: string };
  const appVersion = Constants.expoConfig?.version;

  return (
    <Screen padded={false}>
      <ScreenHeader title="Settings" onBack={() => router.back()} />

      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {user ? (
          <FadeInView style={styles.identity}>
            <AvatarPicker
              uid={user.uid}
              photoURL={photoURL}
              initials={(username || user.email || 'W').slice(0, 1).toUpperCase()}
              onChanged={setPhotoURL}
            />
            {username ? <Text style={styles.handle}>@{username}</Text> : null}
          </FadeInView>
        ) : null}

        <SettingsSection title="Profile" index={1}>
          <Card>
            <View style={styles.form}>
              <TextField
                label="Username"
                value={username}
                onChangeText={(t) => setUsername(t.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
                autoCapitalize="none"
                autoCorrect={false}
                editable={!usernameLocked}
                style={usernameLocked ? styles.lockedInput : undefined}
                hint={
                  usernameLocked
                    ? 'Usernames are permanent and can’t be changed.'
                    : 'You can set your username once. After saving it can’t be changed.'
                }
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
            </View>
          </Card>
          <PrimaryButton label="Save changes" onPress={handleSave} loading={saving} />
        </SettingsSection>

        <SettingsSection title="About" index={2}>
          <RowGroup>
            <SettingsRow
              icon="lock-closed-outline"
              label="Privacy policy"
              onPress={() => {
                if (legal.privacyPolicyUrl) void Linking.openURL(legal.privacyPolicyUrl);
              }}
              disabled={!legal.privacyPolicyUrl}
            />
            <SettingsRow
              icon="information-circle"
              label="Terms of use"
              onPress={() => {
                if (legal.termsUrl) void Linking.openURL(legal.termsUrl);
              }}
              disabled={!legal.termsUrl}
            />
          </RowGroup>
        </SettingsSection>

        <SettingsSection title="Account" index={3}>
          <PrimaryButton
            label="Sign out"
            onPress={() => setConfirmSignOut(true)}
            variant="secondary"
            loading={signingOut}
            icon={<Icon name="exit-outline" size={18} color={colors.goldLight} />}
          />
          <RowGroup>
            <SettingsRow
              icon="person-outline"
              label="Blocked users"
              onPress={() => router.push('/blocked-users')}
            />
          </RowGroup>
          <RowGroup>
            <SettingsRow
              icon="trash-outline"
              label="Delete account"
              onPress={() => setConfirmDelete(true)}
              destructive
              loading={deleting}
            />
          </RowGroup>
          <Text style={styles.deleteHint}>
            Permanently removes your profile, shelf, posts, rooms and photos. This cannot be undone.
          </Text>
        </SettingsSection>

        {appVersion ? (
          <FadeInView index={4}>
            <Text style={styles.version}>Hora · Version {appVersion}</Text>
          </FadeInView>
        ) : null}

        <ConfirmSheet
          visible={confirmSignOut}
          title="Sign out?"
          message="You can sign back in at any time."
          confirmLabel="Sign out"
          destructive
          onConfirm={handleSignOut}
          onCancel={() => setConfirmSignOut(false)}
        />

        <ConfirmSheet
          visible={confirmDelete}
          title="Delete your account?"
          message="Everything you've added to Hora is erased immediately and cannot be recovered."
          confirmLabel="Delete forever"
          destructive
          onConfirm={handleDeleteAccount}
          onCancel={() => setConfirmDelete(false)}
        />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  lockedInput: { color: colors.textSecondary },
  content: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxxl,
    paddingTop: spacing.sm,
    gap: spacing.xxl,
  },
  identity: { alignItems: 'center', gap: spacing.sm },
  handle: { ...typography.bodyStrong, color: colors.textSecondary },

  form: { gap: spacing.lg },


  deleteHint: {
    ...typography.caption,
    color: colors.textMuted,
    textAlign: 'center',
    paddingHorizontal: spacing.lg,
  },
  version: { ...typography.micro, color: colors.textMuted, textAlign: 'center' },
});
