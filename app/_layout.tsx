import {
  Geist_400Regular,
  Geist_500Medium,
  Geist_600SemiBold,
  Geist_700Bold,
} from '@expo-google-fonts/geist';
import { Stack, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useAuth } from '@/hooks/useAuth';
import { useOnboarding } from '@/hooks/useOnboarding';
import { usePushNotifications } from '@/hooks/usePushNotifications';
import { isSupabaseConfigured } from '@/lib/supabase';
import { UserCollectionsProvider } from '@/providers/UserCollectionsProvider';
import { colors } from '@/theme';

SplashScreen.preventAutoHideAsync();

function AuthGate({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const { status: onboardingStatus } = useOnboarding();
  const segments = useSegments();
  const router = useRouter();
  usePushNotifications(user?.uid);

  useEffect(() => {
    if (loading || onboardingStatus === 'loading') return;

    const inAuthGroup = segments[0] === '(auth)';
    const inOnboarding = (segments[0] as string) === 'onboarding';
    const atRoot = !segments[0];

    if (!isSupabaseConfigured) {
      if (inAuthGroup || atRoot) router.replace('/(tabs)/explore');
      return;
    }

    if (!user) {
      if (!inAuthGroup) router.replace('/(auth)/login');
      return;
    }

    // First-run: authenticated but hasn't seen onboarding → route there
    // instead of the app. Once complete, onboarding lands them on the
    // camera, not the tab bar (the rule the app teaches works better when
    // the first action after learning it is the one it describes).
    if (onboardingStatus === 'needed' && !inOnboarding) {
      // Route type table regenerates from the app/ tree; cast is needed
      // until Expo Router refreshes its generated types.
      router.replace('/onboarding' as never);
      return;
    }

    if (onboardingStatus === 'complete' && (inAuthGroup || atRoot || inOnboarding)) {
      router.replace('/(tabs)/explore');
    }
  }, [user, loading, onboardingStatus, segments, router]);

  if (loading || onboardingStatus === 'loading') {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={colors.gold} size="large" />
      </View>
    );
  }

  return <>{children}</>;
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Geist_400Regular,
    Geist_500Medium,
    Geist_600SemiBold,
    Geist_700Bold,
  });

  useEffect(() => {
    if (fontsLoaded || fontError) {
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) {
    return null;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.bg }}>
      <SafeAreaProvider>
        <StatusBar style="light" />
        <AuthGate>
          <UserCollectionsProvider>
            <Stack
              screenOptions={{
                headerStyle: { backgroundColor: colors.bg },
                headerTintColor: colors.textPrimary,
                headerTitleStyle: { color: colors.textPrimary, fontFamily: 'Geist_600SemiBold' },
                contentStyle: { backgroundColor: colors.bg },
                headerShadowVisible: false,
              }}
            >
              <Stack.Screen name="(auth)" options={{ headerShown: false }} />
              <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
              <Stack.Screen name="watch/[id]" options={{ headerShown: false }} />
              <Stack.Screen name="onboarding" options={{ headerShown: false, gestureEnabled: false }} />
              <Stack.Screen name="settings" options={{ headerShown: false }} />
              <Stack.Screen name="collection" options={{ headerShown: false }} />
              <Stack.Screen name="users/[uid]" options={{ headerShown: false }} />
              <Stack.Screen name="notifications" options={{ headerShown: false }} />
              <Stack.Screen name="rooms" options={{ headerShown: false }} />
              <Stack.Screen name="users/[uid]/followers" options={{ headerShown: false }} />
              <Stack.Screen name="users/[uid]/following" options={{ headerShown: false }} />
            </Stack>
          </UserCollectionsProvider>
        </AuthGate>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
