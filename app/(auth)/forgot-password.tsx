import { Link } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text } from 'react-native';
import { Logo } from '@/components/Logo';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { AmbientBackdrop } from '@/components/ui/AmbientBackdrop';
import { FadeInView } from '@/components/ui/FadeInView';
import { isSupabaseConfigured, SUPABASE_SETUP_MESSAGE, supabase } from '@/lib/supabase';
import { colors, spacing, typography } from '@/theme';

/** Where the reset link lands: a page on the Hora site that sets the new
 *  password. Must be in Supabase Auth → URL Configuration → Redirect URLs. */
const RESET_PASSWORD_URL = 'https://hora.wristshelf.workers.dev/auth/reset/';

/**
 * Password reset with Supabase's standard email (no custom template needed):
 * the email's link opens RESET_PASSWORD_URL, where the user picks a new
 * password, then signs in here with it.
 */
export default function ForgotPasswordScreen() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);

  async function sendLink() {
    setError(null);
    if (!isSupabaseConfigured) return setError(SUPABASE_SETUP_MESSAGE);
    const address = email.trim();
    if (!address.includes('@')) return setError('Enter the email address of your account.');
    setLoading(true);
    try {
      const { error: sendError } = await supabase.auth.resetPasswordForEmail(address, {
        redirectTo: RESET_PASSWORD_URL,
      });
      if (sendError) throw sendError;
      setSentTo(address);
    } catch (e) {
      setError(humanize(e));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Screen>
      <AmbientBackdrop />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <FadeInView variant="fade" style={styles.header}>
            <Logo size="md" showWordmark />
            <Text style={styles.title}>Reset your password</Text>
          </FadeInView>

          <FadeInView index={2} style={styles.form}>
            <TextField
              label="Email"
              value={email}
              onChangeText={(v) => {
                setEmail(v);
                setSentTo(null);
              }}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              autoComplete="email"
              placeholder="you@example.com"
            />

            {sentTo ? (
              // Same message whether or not the account exists: don't reveal
              // which emails are registered.
              <Text style={styles.info}>
                {`If ${sentTo} has a Hora account, we’ve emailed it a reset link. Open it, choose a new password, then come back here and sign in. Check your spam folder if it doesn’t arrive.`}
              </Text>
            ) : null}
            {error ? <Text style={styles.error}>{error}</Text> : null}

            <PrimaryButton
              label={sentTo ? 'Send the link again' : 'Send reset link'}
              variant={sentTo ? 'secondary' : 'primary'}
              onPress={sendLink}
              loading={loading}
              style={styles.cta}
            />
          </FadeInView>

          <FadeInView index={4} variant="fade" style={styles.footer}>
            <Link href="/(auth)/login" style={styles.link}>
              Back to sign in
            </Link>
          </FadeInView>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

function humanize(error: unknown): string {
  const message =
    typeof error === 'object' && error !== null && 'message' in error
      ? String((error as { message: string }).message)
      : '';
  const m = message.toLowerCase();
  if (m.includes('network') || m.includes('fetch failed')) {
    return "Can't reach the server. Check your connection and try again.";
  }
  if (m.includes('rate limit') || m.includes('too many') || m.includes('security purposes')) {
    return 'Too many requests. Wait a minute and try again.';
  }
  return message || 'Something went wrong. Please try again.';
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, paddingVertical: spacing.xxxl, gap: spacing.xxl },
  header: { gap: spacing.md, marginTop: spacing.lg, alignItems: 'center' },
  title: { ...typography.title, color: colors.textPrimary },
  form: { gap: spacing.xl },
  cta: { marginTop: spacing.md },
  info: { ...typography.caption, color: colors.textMuted },
  error: { ...typography.caption, color: colors.danger },
  footer: { flexDirection: 'row', justifyContent: 'center', marginTop: 'auto' },
  link: { ...typography.bodyStrong, color: colors.gold },
});
