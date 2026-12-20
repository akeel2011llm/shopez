export const LOCALES = ['en', 'ar'] as const;
export type Locale = (typeof LOCALES)[number];
export type Direction = 'ltr' | 'rtl';

export const DEFAULT_LOCALE: Locale = 'en';
export const LOCALE_STORAGE_KEY = 'shopez.locale';

export const LOCALE_DIRECTION: Record<Locale, Direction> = { en: 'ltr', ar: 'rtl' };

/** Each language is named in itself, so a reader can find theirs from any state. */
export const LOCALE_NAME: Record<Locale, string> = { en: 'English', ar: 'العربية' };

/**
 * BCP 47 tags for Intl. Arabic is pinned to the Gregorian calendar and Latin
 * digits so prices, dates and counts read the same as the dinar amounts the
 * database and receipts use.
 */
export const INTL_TAG: Record<Locale, string> = {
  en: 'en-BH',
  ar: 'ar-BH-u-ca-gregory-nu-latn',
};

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (LOCALES as readonly string[]).includes(value);
}

export function readStoredLocale(): Locale | null {
  try {
    const stored = window.localStorage.getItem(LOCALE_STORAGE_KEY);
    return isLocale(stored) ? stored : null;
  } catch {
    // Storage can be blocked (private mode, strict cookie settings).
    return null;
  }
}

/** A saved choice wins; otherwise follow the browser's language. */
export function detectLocale(): Locale {
  const stored = readStoredLocale();
  if (stored) return stored;
  const preferred = typeof navigator === 'undefined' ? '' : navigator.language;
  return preferred.toLowerCase().startsWith('ar') ? 'ar' : DEFAULT_LOCALE;
}

export function applyDocumentLocale(locale: Locale): void {
  const root = document.documentElement;
  root.lang = locale;
  root.dir = LOCALE_DIRECTION[locale];
}
