'use client';

import { ThemeSelect } from '@ovranto/ui-web';
import { useRouter } from 'next/navigation';

import {
  THEME_COOKIE_MAX_AGE_SECONDS,
  THEME_COOKIE_NAME,
  type ThemePreference,
} from '@/shared/lib/theme-preference';

type ThemeSwitcherProps = {
  initialTheme: ThemePreference;
  labels: {
    title: string;
    system: string;
    light: string;
    dark: string;
  };
};

export function ThemeSwitcher({ initialTheme, labels }: ThemeSwitcherProps) {
  const router = useRouter();

  return (
    <ThemeSelect
      initialPreference={initialTheme}
      labels={{
        label: labels.title,
        system: labels.system,
        light: labels.light,
        dark: labels.dark,
      }}
      cookieName={THEME_COOKIE_NAME}
      cookieMaxAgeSeconds={THEME_COOKIE_MAX_AGE_SECONDS}
      onPreferenceChange={() => router.refresh()}
      className="min-h-10 max-w-32 rounded-lg border border-border bg-card px-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    />
  );
}
