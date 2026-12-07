import Constants from 'expo-constants';
import { Link } from 'expo-router';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
} from 'react-native';
import { Logo } from '@/components/Logo';
import { AmbientBackdrop } from '@/components/ui/AmbientBackdrop';
import { FadeInView } from '@/components/ui/FadeInView';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { isSupabaseConfigured, SUPABASE_SETUP_MESSAGE, supabase } from '@/lib/supabase';
import { ensureUserProfile } from '@/services/user';
import { colors, spacing, typography } from '@/theme';

const legal = (Constants.expoConfig?.extra ?? {}) as { privacyPolicyUrl?: string; termsUrl?: string };

const EMAIL_CONFIRMED_URL = 'https://hora.wristshelf.workers.dev/auth/confirmed/';

function openLegal(url?: string) {
  if (url) void Linking.openURL(url);
}

export default function RegisterScreen() {
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleRegister() {
    setError(null);
    if (!isSupabaseConfigured) {
      setError(SUPABASE_SETUP_MESSAGE);
      return;
    }
    const chosen = username.trim();
    if (!chosen || !email.trim() || !password) {
      setError('Enter a username, your email and a password.');
      return;
    }
    if (!/^[a-z0-9_]{3,20}$/.test(chosen)) {
      setError('Usernames are 3–20 characters: lowercase letters, numbers and _.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    setLoading(true);
    try {
      // Checked up front: usernames are permanent, so never silently hand out
      // "name_a1b2c3" because the chosen one was taken.
      const { data: availability, error: availabilityError } = await supabase.rpc(
        'username_available',
        { name: chosen },
      );
      // PGRST202 = the function isn't in the database yet (migration
      // moderation_and_usernames.sql not run). Don't block sign-up over it;
      // the unique index still prevents duplicate usernames.
      const checkSkipped = availabilityError?.code === 'PGRST202';
      if (availabilityError && !checkSkipped) throw availabilityError;
      if (!checkSkipped && availability !== 'ok') {
        setError(
          availability === 'taken'
            ? `The username "${chosen}" is already taken. Try another one.`
            : availability === 'blocked'
              ? "That username isn't allowed. Offensive usernames aren't permitted on Hora."
              : 'Usernames are 3–20 characters: lowercase letters, numbers and _.',
        );
        return;
      }

      const { data, error: signUpError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          // Where the confirmation link lands after Supabase verifies it. Must
          // be in Auth → URL Configuration → Redirect URLs, or Supabase falls
          // back to the Site URL (which was localhost).
          emailRedirectTo: EMAIL_CONFIRMED_URL,
          // The signup trigger stores `username` (permanently) and uses it as
          // the display name. needs_onboarding routes only brand-new accounts
          // through /onboarding.
          data: {
            username: chosen,
            display_name: chosen,
            needs_onboarding: true,
          },
        },
      });
      if (signUpError) throw signUpError;
      if (data.user && data.session) {
        await ensureUserProfile(data.user.id, {
          displayName: chosen,
          email: data.user.email ?? null,
        });
      } else if (data.user && !data.session) {
        setError('Check your inbox to confirm your email, then sign in.');
      }
    } catch (e: unknown) {
      const message =
        typeof e === 'object' && e !== null && 'message' in e
          ? String((e as { message: string }).message)
          : '';
      const normalized = message.toLowerCase();
      if (
        normalized.includes('fetch failed') ||
        normalized.includes('network request failed') ||
        normalized.includes('hostname could not be found')
      ) {
        setError("Can't reach the server. Check your connection and try again.");
      } else if (normalized.includes('already registered')) {
        setError('That email is already registered.');
      } else if (normalized.includes('password')) {
        setError('Password is too weak.');
      } else {
        setError(message || 'Something went wrong. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <Screen>
      <AmbientBackdrop />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <FadeInView variant="fade" style={styles.header}>
            <Logo size="md" showWordmark />
          </FadeInView>

          <FadeInView index={2} style={styles.form}>
            <TextField
              label="Username"
              value={username}
              onChangeText={(v) => setUsername(v.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="e.g. speedy_tuesday"
              hint="Choose carefully: your username can't be changed later."
            />
            <TextField
              label="Email"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
              autoComplete="email"
              placeholder="you@example.com"
            />
            <TextField
              label="Password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              placeholder="At least 8 characters"
            />
            {error ? <Text style={styles.error}>{error}</Text> : null}
            <Text style={styles.rules}>
              By creating an account you agree to the community rules: no insults, hate or harassment, no
              offensive usernames and no inappropriate photos. Breaking them gets your account banned. You
              also agree to the{' '}
              <Text style={styles.rulesLink} onPress={() => openLegal(legal.termsUrl)}>
                Terms of Use
              </Text>{' '}
              and{' '}
              <Text style={styles.rulesLink} onPress={() => openLegal(legal.privacyPolicyUrl)}>
                Privacy Policy
              </Text>
              .
            </Text>
            <PrimaryButton label="Create account" onPress={handleRegister} loading={loading} style={styles.cta} />
          </FadeInView>

          <FadeInView index={4} variant="fade" style={styles.footer}>
            <Text style={styles.footerText}>Already have an account?</Text>
            <Link href="/(auth)/login" style={styles.link}>
              Sign in
            </Link>
          </FadeInView>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, paddingVertical: spacing.xxxl, gap: spacing.xxl },
  header: { gap: spacing.md, marginTop: spacing.lg, alignItems: 'center' },
  cta: { marginTop: spacing.md },
  form: { gap: spacing.xl },
  error: { ...typography.caption, color: colors.danger },
  rules: { ...typography.caption, color: colors.textMuted },
  rulesLink: { color: colors.gold, textDecorationLine: 'underline' },
  footer: { flexDirection: 'row', justifyContent: 'center', alignItems: 'baseline', gap: spacing.sm, marginTop: 'auto' },
  footerText: { ...typography.body, color: colors.textMuted },
  link: { ...typography.bodyStrong, color: colors.gold },
});
