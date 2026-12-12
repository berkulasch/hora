import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Icon } from '@/components/Icon';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Screen } from '@/components/Screen';
import { RowGroup, SettingsRow, SettingsSection, ToggleRow } from '@/components/settings/SettingsRows';
import { useToast } from '@/components/ui/Toast';
import { ProfileHeader } from '@/features/profile/ProfileHeader';
import { useAuth } from '@/hooks/useAuth';
import { getUserProfile, updatePrivacy } from '@/services/user';
import { colors, spacing } from '@/theme';
import { ProfilePrivacy, UserProfile } from '@/types';

const DEFAULT_PRIVACY: ProfilePrivacy = { isPrivate: true, showShelfValue: true, showWishlist: false };

/**
 * Your own profile: who you are, and the switches for what other people can
 * see. Your shelf lives in the Shelf tab; profile edits and account actions
 * live in Settings.
 */
export default function ProfileScreen() {
  const router = useRouter();
  const toast = useToast();
  const { user } = useAuth();
  const [profile, setProfile] = useState<UserProfile | null>(null);

  // Refetch on focus so edits made in Settings (photo, username) show on return.
  useFocusEffect(
    useCallback(() => {
      if (!user) return;
      let cancelled = false;
      getUserProfile(user.uid).then((p) => {
        if (!cancelled && p) setProfile(p);
      });
      return () => {
        cancelled = true;
      };
    }, [user]),
  );

  const privacy = profile?.privacy ?? DEFAULT_PRIVACY;

  // Optimistic: flip at once, put it back if the save fails.
  async function setPrivacy(patch: Partial<ProfilePrivacy>) {
    if (!user || !profile) return;
    const before = privacy;
    setProfile({ ...profile, privacy: { ...before, ...patch } });
    try {
      await updatePrivacy(user.uid, patch);
    } catch (e) {
      setProfile((p) => (p ? { ...p, privacy: before } : p));
      toast.error('Could not save', e instanceof Error ? e.message : 'Try again.');
    }
  }

  return (
    <Screen padded={false}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <ProfileHeader
          photoURL={profile?.photoURL}
          displayName={profile?.displayName}
          username={profile?.username}
          location={profile?.location}
          bio={profile?.bio}
          joinedAt={profile?.createdAt}
          onAvatarPress={() => router.push('/settings')}
          stats={[
            {
              label: 'Followers',
              singular: 'Follower',
              value: profile?.followersCount ?? 0,
              onPress: () =>
                user?.uid && router.push({ pathname: '/users/[uid]/followers', params: { uid: user.uid } }),
            },
            {
              label: 'Following',
              value: profile?.followingCount ?? 0,
              onPress: () =>
                user?.uid && router.push({ pathname: '/users/[uid]/following', params: { uid: user.uid } }),
            },
          ]}
          actions={
            <PrimaryButton
              label="Edit"
              variant="secondary"
              size="sm"
              icon={<Icon name="create-outline" size={14} color={colors.textPrimary} />}
              onPress={() => router.push('/settings')}
              style={{ flex: 1 }}
            />
          }
        />

        <View style={styles.sections}>
          <SettingsSection
            title="Privacy"
            index={1}
            footer="Your purchase prices, target prices and notes are never shown to anyone else."
          >
            <RowGroup>
              <ToggleRow
                icon="hora-private"
                label="Private shelf"
                description={
                  privacy.isPrivate
                    ? 'Only people you follow each other with can see your shelf.'
                    : 'Anyone on Hora can see your shelf.'
                }
                value={privacy.isPrivate}
                onChange={(v) => setPrivacy({ isPrivate: v })}
                disabled={!profile}
              />
              <ToggleRow
                icon="hora-value"
                label="Show shelf value"
                description={
                  privacy.showShelfValue
                    ? 'People who can see your shelf also see its estimated value.'
                    : 'Your shelf value is visible only to you.'
                }
                value={privacy.showShelfValue}
                onChange={(v) => setPrivacy({ showShelfValue: v })}
                disabled={!profile}
              />
              <ToggleRow
                icon="heart-outline"
                label="Show wishlist"
                description={
                  privacy.showWishlist
                    ? 'People who can see your shelf also see the watches you want.'
                    : 'Your wishlist is visible only to you.'
                }
                value={privacy.showWishlist}
                onChange={(v) => setPrivacy({ showWishlist: v })}
                disabled={!profile}
              />
            </RowGroup>
          </SettingsSection>

          <SettingsSection title="Account" index={2}>
            <RowGroup>
              <SettingsRow icon="settings-outline" label="Settings" onPress={() => router.push('/settings')} />
            </RowGroup>
          </SettingsSection>
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: spacing.xxxl, paddingTop: spacing.lg },
  sections: { paddingHorizontal: spacing.lg, paddingTop: spacing.xl, gap: spacing.xxl },
});
