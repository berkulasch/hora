import { Link } from 'expo-router';
import { createUserWithEmailAndPassword, updateProfile } from 'firebase/auth';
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
import { auth, FIREBASE_SETUP_MESSAGE, isFirebaseConfigured } from '@/lib/firebase';
import { ensureUserProfile } from '@/services/user';
import { colors, spacing, typography } from '@/theme';

export default function RegisterScreen() {
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleRegister() {
    setError(null);
    if (!isFirebaseConfigured || !auth) {
      setError(FIREBASE_SETUP_MESSAGE);
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    setLoading(true);
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      if (displayName.trim()) {
        await updateProfile(cred.user, { displayName: displayName.trim() });
      }
      await ensureUserProfile(cred.user.uid, {
        displayName: displayName.trim() || cred.user.email,
        email: cred.user.email,
      });
    } catch (e: unknown) {
      if (typeof e === 'object' && e !== null && 'code' in e) {
        const code = String((e as { code: string }).code);
        if (code === 'auth/email-already-in-use') {
          setError('That email is already registered.');
        } else if (code === 'auth/weak-password') {
          setError('Password is too weak.');
        } else {
          setError(code.replace('auth/', '').replace(/-/g, ' '));
        }
      } else {
        setError('Something went wrong. Please try again.');
      }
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
            <Logo size="md" />
            <Text style={styles.title}>Create your shelf</Text>
            <Text style={styles.subtitle}>
              Build your watch collection, track its value, and share it with friends.
            </Text>
          </View>

          <View style={styles.form}>
            <TextField
              label="Display name"
              value={displayName}
              onChangeText={setDisplayName}
              placeholder="e.g. Watch Collector"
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
              placeholder="At least 6 characters"
            />
            {error ? <Text style={styles.error}>{error}</Text> : null}
            <PrimaryButton label="Create account" onPress={handleRegister} loading={loading} />
          </View>

          <View style={styles.footer}>
            <Text style={styles.footerText}>Already have an account?</Text>
            <Link href="/(auth)/login" style={styles.link}>
              Sign in
            </Link>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, paddingVertical: spacing.xxxl, gap: spacing.xxl },
  header: { gap: spacing.md, marginTop: spacing.lg },
  title: { ...typography.title, color: colors.textPrimary },
  subtitle: { ...typography.body, color: colors.textMuted },
  form: { gap: spacing.lg },
  error: { ...typography.caption, color: colors.danger },
  footer: { alignItems: 'center', gap: spacing.sm, marginTop: 'auto' },
  footerText: { ...typography.body, color: colors.textMuted },
  link: { ...typography.bodyStrong, color: colors.gold },
});
