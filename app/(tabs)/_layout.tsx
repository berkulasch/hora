import { Tabs } from 'expo-router';
import { LuxTabBar } from '@/components/LuxTabBar';
import { colors } from '@/theme';

export default function TabsLayout() {
  return (
    <Tabs
      tabBar={(props) => <LuxTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: colors.bg },
        // No scene fade: an interrupted fade can leave a lazily-mounted tab
        // stuck at opacity 0 (black screen). Screens animate their own content.
        animation: 'none',
      }}
    >
      {/* Explore is the home page: the week's best, then the catalogue. */}
      <Tabs.Screen name="explore" options={{ title: 'Home' }} />
      <Tabs.Screen name="collection" options={{ title: 'Shelf' }} />
      <Tabs.Screen name="rooms" options={{ title: 'Rooms' }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile' }} />
    </Tabs>
  );
}
