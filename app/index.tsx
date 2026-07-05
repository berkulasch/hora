import { ActivityIndicator, View } from 'react-native';
import { colors } from '@/theme';

// AuthGate in _layout.tsx decides where to send the user (login or tabs).
// This screen is a neutral placeholder shown for the one frame before that redirect fires.
export default function Index() {
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
      <ActivityIndicator color={colors.gold} />
    </View>
  );
}
