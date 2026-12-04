// Keep the app-local SSR import boundary; implementation is shared and server-safe.
export {
  parseThemePreference,
  THEME_COOKIE_MAX_AGE_SECONDS,
  THEME_COOKIE_NAME,
  type ThemePreference,
} from '@ovranto/ui-web/theme-preference';
