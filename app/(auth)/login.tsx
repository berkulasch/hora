import type { User } from '@supabase/supabase-js';
import { Link } from 'expo-router';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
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
import { colors, radius, spacing, typography } from '@/theme';

export default function LoginScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleLogin() {
    setError(null);
    if (!isSupabaseConfigured) {
      setError(SUPABASE_SETUP_MESSAGE);
      return;
    }
    const identifier = email.trim();
    if (!identifier || !password) {
      setError('Enter your username or email, and your password.');
      return;
    }
    setLoading(true);
    try {
      const user = identifier.includes('@')
        ? await signInWithEmail(identifier, password)
        : await signInWithUsername(identifier, password);
      await ensureUserProfile(user.id, {
        displayName: (user.user_metadata?.display_name as string | undefined) ?? null,
        email: user.email ?? null,
      });
    } catch (e: unknown) {
      setError(humanizeAuthError(e));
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
            <Logo size="lg" showWordmark tagline="The collector’s shelf" />
          </FadeInView>

          {!isSupabaseConfigured ? (
            <Text style={styles.setupNotice}>{SUPABASE_SETUP_MESSAGE}</Text>
          ) : null}

          <FadeInView index={2} style={styles.form}>
            <TextField
              label="Username or email"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              autoComplete="username"
              textContentType="username"
              placeholder="speedy_tuesday or you@example.com"
            />
            <TextField
              label="Password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoComplete="password"
              placeholder="••••••••"
            />
            {error ? <Text style={styles.error}>{error}</Text> : null}

            <PrimaryButton label="Sign in" onPress={handleLogin} loading={loading} style={styles.cta} />
            <Link href={'/(auth)/forgot-password' as never} style={styles.forgot}>
              Forgot password?
            </Link>
          </FadeInView>

          <FadeInView index={4} variant="fade" style={styles.footer}>
            <Text style={styles.footerText}>New to Hora?</Text>
            <Link href="/(auth)/register" style={styles.link}>
              Create an account
            </Link>
          </FadeInView>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

async function signInWithEmail(email: string, password: string): Promise<User> {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data.user;
}

/** Usernames resolve to an email server-side (the `username-sign-in` Edge
 * Function), so no email ever reaches the client. */
async function signInWithUsername(username: string, password: string): Promise<User> {
  const { data, error } = await supabase.functions.invoke<{
    session?: { access_token: string; refresh_token: string };
    error?: string;
  }>('username-sign-in', { body: { username, password } });
  if (error) throw error;
  if (!data?.session) throw new Error(data?.error ?? 'Invalid login credentials');
  const { data: set, error: setError } = await supabase.auth.setSession(data.session);
  if (setError) throw setError;
  if (!set.user) throw new Error('Invalid login credentials');
  return set.user;
}

function humanizeAuthError(error: unknown): string {
  const message =
    typeof error === 'object' && error !== null && 'message' in error
      ? String((error as { message: string }).message)
      : '';
  const normalized = message.toLowerCase();
  if (
    normalized.includes('fetch failed') ||
    normalized.includes('network request failed') ||
    normalized.includes('hostname could not be found')
  ) {
    return "Can't reach the server. Check your connection and try again.";
  }
  if (normalized.includes('invalid login credentials')) {
    return 'Username, email or password is incorrect.';
  }
  if (normalized.includes('banned')) {
    return 'This account has been banned for breaking the community rules.';
  }
  if (normalized.includes('email not confirmed')) {
    return 'Confirm your email first. Check your inbox for the confirmation link.';
  }
  if (normalized.includes('is invalid') && normalized.includes('email')) {
    return 'That email address looks invalid.';
  }
  if (normalized.includes('rate limit') || normalized.includes('too many')) {
    return 'Too many attempts. Try again later.';
  }
  if (normalized.includes('network')) {
    return 'Network error. Check your connection.';
  }
  return message || 'Something went wrong. Please try again.';
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, paddingVertical: spacing.xxxl, gap: spacing.xxl },
  header: { gap: spacing.lg, alignItems: 'center', marginTop: spacing.xxl },
  cta: { marginTop: spacing.md },
  setupNotice: {
    ...typography.caption,
    color: colors.gold,
    textAlign: 'center',
    paddingHorizontal: spacing.md,
    backgroundColor: colors.goldSubtle,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    overflow: 'hidden',
  },
  form: { gap: spacing.xl },
  error: { ...typography.caption, color: colors.danger },
  footer: { flexDirection: 'row', justifyContent: 'center', alignItems: 'baseline', gap: spacing.sm, marginTop: 'auto' },
  footerText: { ...typography.body, color: colors.textMuted },
  link: { ...typography.bodyStrong, color: colors.gold },
  forgot: { ...typography.caption, color: colors.textMuted, alignSelf: 'center' },
});
