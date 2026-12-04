'use client';

import { useState } from 'react';

type ThemePreference = 'system' | 'light' | 'dark';

type ThemeSelectProps = {
  initialPreference: ThemePreference;
  labels: Record<ThemePreference | 'label', string>;
  cookieName: string;
  cookieMaxAgeSeconds: number;
  className?: string;
  'data-slot'?: string;
};

/** Shared browser-local appearance control. The app owns SSR and cookie configuration. */
export function ThemeSelect({
  initialPreference,
  labels,
  cookieName,
  cookieMaxAgeSeconds,
  className,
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
        const value = event.target.value;
        const next = value === 'light' || value === 'dark' ? value : 'system';
        const root = document.documentElement;
        root.classList.remove('light', 'dark');
        if (next !== 'system') root.classList.add(next);

        const secure = window.location.protocol === 'https:' ? '; Secure' : '';
        document.cookie = `${cookieName}=${next}; Path=/; Max-Age=${cookieMaxAgeSeconds}; SameSite=Lax${secure}`;
        setPreference(next);
      }}
    >
      <option value="system">{labels.system}</option>
      <option value="light">{labels.light}</option>
      <option value="dark">{labels.dark}</option>
    </select>
  );
}
