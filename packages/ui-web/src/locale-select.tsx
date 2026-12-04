'use client';

import type { ComponentProps } from 'react';

type LocaleSelectProps = Omit<ComponentProps<'select'>, 'children'>;

/** Native language control; persistence and account behavior belong to the app. */
export function LocaleSelect(props: LocaleSelectProps) {
  return (
    <select {...props}>
      <option value="uk">Українська</option>
      <option value="en">English</option>
    </select>
  );
}
