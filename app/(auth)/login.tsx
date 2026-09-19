import { Link } from 'expo-router';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Logo } from '@/components/Logo';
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
    setLoading(true);
    try {
      const { data, error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (signInError) throw signInError;
      await ensureUserProfile(data.user.id, {
        displayName: (data.user.user_metadata?.display_name as string | undefined) ?? null,
        email: data.user.email ?? null,
      });
    } catch (e: unknown) {
      setError(humanizeAuthError(e));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Screen>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.header}>
            <Logo size="lg" showWordmark />
          </View>

          {!isSupabaseConfigured ? (
            <Text style={styles.setupNotice}>{SUPABASE_SETUP_MESSAGE}</Text>
          ) : null}

          <View style={styles.form}>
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
              autoComplete="password"
              placeholder="••••••••"
            />
            {error ? <Text style={styles.error}>{error}</Text> : null}

            <PrimaryButton label="Sign in" onPress={handleLogin} loading={loading} />
          </View>

          <View style={styles.footer}>
            <Text style={styles.footerText}>New to WristShelf?</Text>
            <Link href="/(auth)/register" style={styles.link}>
              Create an account
            </Link>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

function humanizeAuthError(error: unknown): string {
  const message =
    typeof error === 'object' && error !== null && 'message' in error
      ? String((error as { message: string }).message)
      : '';
  const normalized = message.toLowerCase();
  if (normalized.includes('invalid login credentials')) {
    return 'Email or password is incorrect.';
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
  header: { gap: spacing.md, alignItems: 'center', marginTop: spacing.xxl },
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
  form: { gap: spacing.lg },
  error: { ...typography.caption, color: colors.danger },
  footer: { alignItems: 'center', gap: spacing.sm, marginTop: 'auto' },
  footerText: { ...typography.body, color: colors.textMuted },
  link: { ...typography.bodyStrong, color: colors.gold },
});
