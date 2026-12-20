import React, {
  createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useState,
} from 'react';
import {
  LOCALE_DIRECTION, LOCALE_STORAGE_KEY, applyDocumentLocale, detectLocale, isLocale,
  type Direction, type Locale,
} from './locales';
import type { MessageKey } from './messages/en';
import { translate, translatePlural, type Params, type PluralKey } from './translate';
import { formatBHD, formatDate, formatRelativeTime } from '@/lib/utils';
import { formatFils } from '@/lib/money';

interface I18nValue {
  locale: Locale;
  dir: Direction;
  setLocale: (locale: Locale) => void;
  t: (key: MessageKey, params?: Params) => string;
  /** A counted phrase in the grammar of the active language. */
  tp: (base: PluralKey, count: number, params?: Params) => string;
  formatBHD: (amount: number) => string;
  formatFils: (fils: number) => string;
  formatDate: (date: Date | string) => string;
  formatRelativeTime: (date: Date | string) => string;
}

const I18nContext = createContext<I18nValue | null>(null);

// Layout effects do not run on the server, but this app is client-rendered; the
// fallback keeps the hook safe if that ever changes.
const useIsomorphicLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(() => detectLocale());

  // Before paint, so a switch never shows one frame in the wrong direction.
  useIsomorphicLayoutEffect(() => {
    applyDocumentLocale(locale);
  }, [locale]);

  // Another tab changed the language: follow it.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === LOCALE_STORAGE_KEY && isLocale(event.newValue)) {
        setLocaleState(event.newValue);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, next);
    } catch {
      // The choice still applies for this visit if storage is unavailable.
    }
  }, []);

  const value = useMemo<I18nValue>(
    () => ({
      locale,
      dir: LOCALE_DIRECTION[locale],
      setLocale,
      t: (key, params) => translate(locale, key, params),
      tp: (base, count, params) => translatePlural(locale, base, count, params),
      formatBHD: (amount) => formatBHD(amount, locale),
      formatFils: (fils) => formatFils(fils, locale),
      formatDate: (date) => formatDate(date, locale),
      formatRelativeTime: (date) => formatRelativeTime(date, locale),
    }),
    [locale, setLocale]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used inside <I18nProvider>');
  return ctx;
}
