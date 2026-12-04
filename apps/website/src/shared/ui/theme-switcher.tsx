'use client';

import { ThemeSelect } from '@ovranto/ui-web';

import {
  THEME_COOKIE_MAX_AGE_SECONDS,
  THEME_COOKIE_NAME,
  type ThemePreference,
} from '@shared/lib/theme-preference';

const copy = {
  uk: {
    label: 'Тема інтерфейсу',
    system: 'Системна',
    light: 'Світла',
    dark: 'Темна',
  },
  en: {
    label: 'Appearance theme',
    system: 'System',
    light: 'Light',
    dark: 'Dark',
  },
} as const;

/**
 * Root layout reads the same cookie on the server to avoid a theme flash.
 * When "system" is selected, CSS media queries follow OS changes without JS.
 */
export function ThemeSwitcher({
  initialPreference,
  locale,
}: {
  initialPreference: ThemePreference;
  locale: string;
}) {
  const labels = locale === 'en' ? copy.en : copy.uk;

  return (
    <ThemeSelect
      initialPreference={initialPreference}
      labels={labels}
      cookieName={THEME_COOKIE_NAME}
      cookieMaxAgeSeconds={THEME_COOKIE_MAX_AGE_SECONDS}
      data-slot="landing-theme-switcher"
      className="h-11 w-[91px] shrink-0 rounded-xl border border-border bg-card px-2 text-xs font-semibold text-foreground shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:w-[112px] sm:px-3"
    />
  );
}
