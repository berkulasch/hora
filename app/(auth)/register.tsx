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
import { colors, fonts, spacing, typography } from '@/theme';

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
    if (!email.trim() || !password) {
      setError('Enter your email and password.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    setLoading(true);
    try {
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          // The signup trigger derives both username and display_name from this.
          // needs_onboarding routes only brand-new accounts through /onboarding.
          data: {
            display_name: username.trim() || email.trim().split('@')[0],
            needs_onboarding: true,
          },
        },
      });
      if (signUpError) throw signUpError;
      if (data.user && data.session) {
        await ensureUserProfile(data.user.id, {
          displayName: username.trim() || data.user.email,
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
            <Text style={styles.welcome}>Begin your shelf.</Text>
          </FadeInView>

          <FadeInView index={2} style={styles.form}>
            <TextField
              label="Username"
              value={username}
              onChangeText={(v) => setUsername(v.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="e.g. speedy_tuesday"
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
  welcome: { fontFamily: fonts.displayItalic, fontSize: 22, color: colors.textSecondary, marginTop: spacing.md },
  cta: { marginTop: spacing.md },
  form: { gap: spacing.xl },
  error: { ...typography.caption, color: colors.danger },
  footer: { flexDirection: 'row', justifyContent: 'center', alignItems: 'baseline', gap: spacing.sm, marginTop: 'auto' },
  footerText: { ...typography.body, color: colors.textMuted },
  link: { ...typography.bodyStrong, color: colors.gold },
});
