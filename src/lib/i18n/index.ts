import * as Localization from 'expo-localization';
import * as SecureStore from 'expo-secure-store';
import i18n, { changeLanguage } from 'i18next';
import { initReactI18next } from 'react-i18next';
import { Platform } from 'react-native';

import en from './locales/en.json';
import gu from './locales/gu.json';
import hi from './locales/hi.json';
import type { SupportedLocale } from '@/types/domain';

const LOCALE_STORAGE_KEY = 'scrapio_preferred_locale';

const resources = {
  en: { translation: en },
  hi: { translation: hi },
  gu: { translation: gu },
} as const;

export function normalizeLocale(raw?: string | null): SupportedLocale {
  if (!raw) return 'en';
  const code = raw.toLowerCase().split('-')[0];
  if (code === 'hi') return 'hi';
  if (code === 'gu') return 'gu';
  return 'en';
}

export function detectDeviceLocale(): SupportedLocale {
  const locales = Localization.getLocales();
  return normalizeLocale(locales[0]?.languageCode);
}

export async function getSavedLocale(): Promise<SupportedLocale | null> {
  if (Platform.OS === 'web') {
    const val = typeof localStorage !== 'undefined' ? localStorage.getItem(LOCALE_STORAGE_KEY) : null;
    return val ? normalizeLocale(val) : null;
  }
  try {
    const val = await SecureStore.getItemAsync(LOCALE_STORAGE_KEY);
    return val ? normalizeLocale(val) : null;
  } catch {
    return null;
  }
}

export async function setAppLocale(locale: SupportedLocale): Promise<void> {
  await changeLanguage(locale);
  if (Platform.OS === 'web') {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(LOCALE_STORAGE_KEY, locale);
    }
    return;
  }
  try {
    await SecureStore.setItemAsync(LOCALE_STORAGE_KEY, locale);
  } catch {
    // Ignore storage failures in test environments
  }
}

if (!i18n.isInitialized) {
  // eslint-disable-next-line import/no-named-as-default-member
  i18n.use(initReactI18next).init({
    resources,
    lng: detectDeviceLocale(),
    fallbackLng: 'en',
    interpolation: {
      escapeValue: false,
    },
  });
}

export default i18n;
