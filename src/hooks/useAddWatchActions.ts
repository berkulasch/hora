import { Alert } from 'react-native';
import { useRouter } from 'expo-router';

type Options = {
  /** Called after the user picks Scan — e.g. navigate to the add screen. */
  onScan?: () => void;
};

export function useAddWatchActions({ onScan }: Options = {}) {
  const router = useRouter();

  function showAddWatchActions() {
    Alert.alert('Add Watch', 'How would you like to add a watch?', [
      {
        text: 'Scan with Photo',
        onPress: () => {
          if (onScan) {
            onScan();
            return;
          }
          router.push('/collection/add');
        },
      },
      {
        text: 'Add to Community',
        onPress: () => router.push('/collection/add?mode=community'),
      },
      {
        text: 'Browse Catalog',
        onPress: () => router.push('/(tabs)/explore'),
      },
      { text: 'Cancel', style: 'cancel' },
    ]);
  }

  return { showAddWatchActions };
}
