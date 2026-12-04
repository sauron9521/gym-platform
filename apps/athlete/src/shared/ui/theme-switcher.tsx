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
      className="rounded-md border border-border bg-background px-2 py-1 text-xs text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    />
  );
}
