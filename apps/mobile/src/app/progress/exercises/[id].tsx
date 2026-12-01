import { useLocalSearchParams } from 'expo-router';

import { ExerciseProgressScreen } from '@/screens/progress/exercise';

export default function ExerciseProgressRoute() {
  const { id } = useLocalSearchParams<{ id: string | string[] }>();
  return <ExerciseProgressScreen id={typeof id === 'string' ? id : ''} />;
}
