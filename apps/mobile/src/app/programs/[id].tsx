import { useLocalSearchParams } from 'expo-router';

import { ProgramDetailsScreen } from '@/screens/programs/details';

export default function ProgramDetailsRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ProgramDetailsScreen id={id} />;
}
