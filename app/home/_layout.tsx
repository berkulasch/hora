import { Stack } from 'expo-router';
import { colors } from '@/theme';

export default function HomeStackLayout() {
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.bg },
        headerTintColor: colors.textPrimary,
        headerTitleStyle: { color: colors.textPrimary },
        contentStyle: { backgroundColor: colors.bg },
      }}
    >
      <Stack.Screen name="discover" options={{ title: 'Find collectors' }} />
    </Stack>
  );
}
