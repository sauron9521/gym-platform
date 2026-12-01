import { useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useMobileTheme } from '@/shared/config/theme-provider';

import { WorkoutDetailsScreen } from '@/screens/workouts/details';

export default function WorkoutDetailsRoute() {
  const { palette } = useMobileTheme();
  const params = useLocalSearchParams<{ id: string }>();
  return (
    <SafeAreaView
      edges={['left', 'right', 'bottom']}
      style={{ flex: 1, backgroundColor: palette.background }}
    >
      <WorkoutDetailsScreen key={params.id} id={params.id} />
    </SafeAreaView>
  );
}
