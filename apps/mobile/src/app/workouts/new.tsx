import { useAuth } from '@/features/auth';
import { hasAthleteAccess } from '@/features/auth/capabilities';
import { CreateWorkoutScreen } from '@/screens/workouts/create';

export default function CreateWorkoutRoute() {
  const { account, capabilities } = useAuth();
  if (!account || !hasAthleteAccess(capabilities)) return null;
  return <CreateWorkoutScreen key={account.id} />;
}
