import * as AppleAuthentication from 'expo-apple-authentication';
import { Link } from 'expo-router';
import {
  OAuthProvider,
  signInWithCredential,
  signInWithEmailAndPassword,
} from 'firebase/auth';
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

export default function LoginScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [appleAvailable] = useState(Platform.OS === 'ios');

  async function handleLogin() {
    setError(null);
    if (!isFirebaseConfigured || !auth) {
      setError(FIREBASE_SETUP_MESSAGE);
      return;
    }
    setLoading(true);
    try {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      await ensureUserProfile(cred.user.uid, {
        displayName: cred.user.displayName,
        email: cred.user.email,
      });
    } catch (e: unknown) {
      setError(humanizeAuthError(e));
    } finally {
      setLoading(false);
    }
  }

  async function handleApple() {
    setError(null);
    if (!isFirebaseConfigured || !auth) {
      setError(FIREBASE_SETUP_MESSAGE);
      return;
    }
    try {
      const appleCredential = await AppleAuthentication.signInAsync({
        requestedScopes: [
          AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
          AppleAuthentication.AppleAuthenticationScope.EMAIL,
        ],
      });
      if (!appleCredential.identityToken) {
        setError('Apple sign-in failed: no identity token.');
        return;
      }
      const provider = new OAuthProvider('apple.com');
      const credential = provider.credential({
        idToken: appleCredential.identityToken,
        rawNonce: undefined,
      });
      const userCred = await signInWithCredential(auth, credential);
      const displayName =
        [appleCredential.fullName?.givenName, appleCredential.fullName?.familyName]
          .filter(Boolean)
          .join(' ') || userCred.user.displayName;
      await ensureUserProfile(userCred.user.uid, {
        displayName,
        email: userCred.user.email,
      });
    } catch (e: unknown) {
      if (
        typeof e === 'object' &&
        e !== null &&
        'code' in e &&
        (e as { code: string }).code === 'ERR_REQUEST_CANCELED'
      ) {
        return;
      }
      setError(humanizeAuthError(e));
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
            <Logo size="lg" />
            <Text style={styles.brand}>WristShelf</Text>
            <Text style={styles.tagline}>TRACK · COLLECT · SHARE</Text>
          </View>

          {!isFirebaseConfigured ? (
            <Text style={styles.setupNotice}>{FIREBASE_SETUP_MESSAGE}</Text>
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

            {appleAvailable ? (
              <AppleAuthentication.AppleAuthenticationButton
                buttonType={AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN}
                buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.WHITE}
                cornerRadius={16}
                style={styles.appleButton}
                onPress={handleApple}
              />
            ) : null}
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
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = String((error as { code: string }).code);
    switch (code) {
      case 'auth/invalid-email':
        return 'That email address looks invalid.';
      case 'auth/invalid-credential':
      case 'auth/wrong-password':
      case 'auth/user-not-found':
        return 'Email or password is incorrect.';
      case 'auth/too-many-requests':
        return 'Too many attempts. Try again later.';
      case 'auth/network-request-failed':
        return 'Network error. Check your connection.';
      default:
        return code.replace('auth/', '').replace(/-/g, ' ');
    }
  }
  return 'Something went wrong. Please try again.';
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, paddingVertical: spacing.xxxl, gap: spacing.xxl },
  header: { gap: spacing.md, alignItems: 'center', marginTop: spacing.xxl },
  brand: { ...typography.display, color: colors.textPrimary, fontSize: 30, letterSpacing: -0.5 },
  tagline: { ...typography.micro, color: colors.gold, letterSpacing: 3, fontSize: 10 },
  setupNotice: {
    ...typography.caption,
    color: colors.gold,
    textAlign: 'center',
    paddingHorizontal: spacing.md,
  },
  form: { gap: spacing.lg },
  appleButton: { height: 52 },
  error: { ...typography.caption, color: colors.danger },
  footer: { alignItems: 'center', gap: spacing.sm, marginTop: 'auto' },
  footerText: { ...typography.body, color: colors.textMuted },
  link: { ...typography.bodyStrong, color: colors.gold },
});
