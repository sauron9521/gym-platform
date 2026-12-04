import { useAuth } from '@/features/auth';
import { hasAthleteAccess } from '@/features/auth/capabilities';
import { WorkoutCalendarScreen } from '@/screens/workouts/calendar';

export default function WorkoutCalendarRoute() {
  const { account, capabilities } = useAuth();
  if (!account || !hasAthleteAccess(capabilities)) return null;
  return <WorkoutCalendarScreen key={account.id} />;
}
