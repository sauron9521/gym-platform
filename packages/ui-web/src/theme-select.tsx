'use client';

import { useState } from 'react';

import { parseThemePreference, type ThemePreference } from './theme-preference';

type ThemeSelectProps = {
  initialPreference: ThemePreference;
  labels: Record<ThemePreference | 'label', string>;
  cookieName: string;
  cookieMaxAgeSeconds: number;
  className?: string;
  onPreferenceChange?: (preference: ThemePreference) => void;
  'data-slot'?: string;
};

/** Shared browser-local appearance control. The app owns SSR and cookie configuration. */
export function ThemeSelect({
  initialPreference,
  labels,
  cookieName,
  cookieMaxAgeSeconds,
  className,
  onPreferenceChange,
  'data-slot': dataSlot,
}: ThemeSelectProps) {
  const [preference, setPreference] = useState(initialPreference);

  return (
    <select
      data-slot={dataSlot}
      aria-label={labels.label}
      className={className}
      value={preference}
      onChange={(event) => {
        const next = parseThemePreference(event.target.value);
        const root = document.documentElement;
        root.classList.remove('light', 'dark');
        if (next !== 'system') root.classList.add(next);

        const secure = window.location.protocol === 'https:' ? '; Secure' : '';
        document.cookie = `${cookieName}=${next}; Path=/; Max-Age=${cookieMaxAgeSeconds}; SameSite=Lax${secure}`;
        setPreference(next);
        onPreferenceChange?.(next);
      }}
    >
      <option value="system">{labels.system}</option>
      <option value="light">{labels.light}</option>
      <option value="dark">{labels.dark}</option>
    </select>
  );
}
