import { defaultLocale, isLocale } from '@ovranto/i18n/locales';
import { getMessagesAsync } from '@ovranto/i18n/async';
import { getRequestConfig } from 'next-intl/server';

export default getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale;
  const locale =
    process.env.LANDING_ENABLE_I18N_ROUTES === 'true' && isLocale(requested)
      ? requested
      : defaultLocale;
  return { locale, messages: await getMessagesAsync(locale) };
});
