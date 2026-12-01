import { NotificationSettingsPanel } from '@/features/notifications/settings';
import { AppSettingsScreen } from '@/screens/profile/settings';

export default function AppSettingsRoute() {
  return (
    <AppSettingsScreen>
      <NotificationSettingsPanel />
    </AppSettingsScreen>
  );
}
