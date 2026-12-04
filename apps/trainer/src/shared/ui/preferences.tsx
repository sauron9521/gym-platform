'use client';

import type { Locale } from '@ovranto/i18n';
import { useRouter } from 'next/navigation';
import { ThemeSelect } from '@ovranto/ui-web';

import { getTrainerCopy } from '@/shared/i18n/copy';
import {
  THEME_COOKIE_MAX_AGE_SECONDS,
  THEME_COOKIE_NAME,
  type ThemePreference,
} from '@/shared/lib/theme-preference';

function setPreferenceCookie(name: string, value: string, maxAge: number) {
  const secure = window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${name}=${value}; Path=/; Max-Age=${maxAge}; SameSite=Lax${secure}`;
}

export function Preferences({
  locale,
  initialTheme,
}: {
  locale: Locale;
  initialTheme: ThemePreference;
}) {
  const router = useRouter();
  const t = getTrainerCopy(locale);

  return (
    <div className="flex flex-wrap items-center gap-3">
      <label className="flex items-center gap-2 text-sm text-muted-foreground">
        <span>{t.language}</span>
        <select
          aria-label={t.language}
          defaultValue={locale}
          className="min-h-11 rounded-lg border border-border bg-background px-2 text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          onChange={(event) => {
            const next = event.target.value === 'en' ? 'en' : 'uk';
            setPreferenceCookie('gym-locale', next, 31_536_000);
            router.refresh();
          }}
        >
          <option value="uk">Українська</option>
          <option value="en">English</option>
        </select>
      </label>
      <label className="flex items-center gap-2 text-sm text-muted-foreground">
        <span>{t.theme}</span>
        <ThemeSelect
          initialPreference={initialTheme}
          labels={{ label: t.theme, system: t.system, light: t.light, dark: t.dark }}
          cookieName={THEME_COOKIE_NAME}
          cookieMaxAgeSeconds={THEME_COOKIE_MAX_AGE_SECONDS}
          className="min-h-11 rounded-lg border border-border bg-background px-2 text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        />
      </label>
    </div>
  );
}
