import {
  CormorantGaramond_500Medium,
  CormorantGaramond_600SemiBold,
  CormorantGaramond_700Bold,
} from '@expo-google-fonts/cormorant-garamond';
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
import { View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Aperture } from '@/components/Aperture';
import { ToastProvider } from '@/components/ui/Toast';
import { SendToRoomProvider } from '@/features/rooms/SendToRoom';
import { useAuth } from '@/hooks/useAuth';
import { usePurchasesIdentity } from '@/hooks/usePurchases';
import { usePushNotifications } from '@/hooks/usePushNotifications';
import { isSupabaseConfigured } from '@/lib/supabase';
import { UserCollectionsProvider } from '@/providers/UserCollectionsProvider';
import { colors, fonts } from '@/theme';

SplashScreen.preventAutoHideAsync();

function AuthGate({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  usePushNotifications(user?.uid);
  usePurchasesIdentity(user?.uid);

  useEffect(() => {
    if (loading) return;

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

    // Newly registered account → onboarding instead of the app. Only
    // redirect on entry (from login/register or app launch) so the
    // onboarding screen can navigate onward (to the camera) while the
    // metadata update clearing the flag is still in flight.
    if (user.needsOnboarding) {
      if (inAuthGroup || atRoot) {
        // Route type table regenerates from the app/ tree; cast is needed
        // until Expo Router refreshes its generated types.
        router.replace('/onboarding' as never);
      }
      return;
    }

    if (inAuthGroup || atRoot || inOnboarding) {
      router.replace('/(tabs)/explore');
    }
  }, [user, loading, segments, router]);

  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
        <Aperture size={44} motion="loading" />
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
    CormorantGaramond_500Medium,
    CormorantGaramond_600SemiBold,
    CormorantGaramond_700Bold,
    Jura_300Light: require('../assets/fonts/Jura-Light.ttf'),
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
        <ToastProvider>
          <AuthGate>
            <UserCollectionsProvider>
              <SendToRoomProvider>
                <Stack
                  screenOptions={{
                    headerShown: false,
                    headerStyle: { backgroundColor: colors.bg },
                    headerTintColor: colors.textPrimary,
                    headerTitleStyle: { color: colors.textPrimary, fontFamily: fonts.heading },
                    contentStyle: { backgroundColor: colors.bg },
                    headerShadowVisible: false,
                    animation: 'slide_from_right',
                    gestureEnabled: true,
                    fullScreenGestureEnabled: true,
                  }}
                >
                  <Stack.Screen name="(auth)" options={{ animation: 'fade' }} />
                  <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
                  <Stack.Screen name="watch/[id]" options={{ animation: 'fade_from_bottom' }} />
                  <Stack.Screen name="onboarding" options={{ gestureEnabled: false, animation: 'fade' }} />
                  <Stack.Screen name="settings" />
                  <Stack.Screen name="blocked-users" />
                  <Stack.Screen name="collection" options={{ animation: 'fade_from_bottom' }} />
                  <Stack.Screen name="collections" />
                  <Stack.Screen name="my-collection" />
                  <Stack.Screen name="users/[uid]/index" />
                  <Stack.Screen name="notifications" />
                  <Stack.Screen name="rooms" />
                  <Stack.Screen name="users/[uid]/followers" />
                  <Stack.Screen name="users/[uid]/following" />
                </Stack>
              </SendToRoomProvider>
            </UserCollectionsProvider>
          </AuthGate>
        </ToastProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
