import React from 'react';
import { cn } from '@/lib/utils';
import { useI18n } from '@/i18n/i18n-context';
import { LOCALES, LOCALE_NAME } from '@/i18n/locales';

/** Two-option segmented control. Each language is named in itself. */
export function LanguageSwitcher({ className }: { className?: string }) {
  const { locale, setLocale, t } = useI18n();

  return (
    <div
      role="radiogroup"
      aria-label={t('language.switcher')}
      className={cn('inline-flex gap-1 rounded-xl bg-muted p-1', className)}
    >
      {LOCALES.map((code) => {
        const selected = code === locale;
        return (
          <button
            key={code}
            type="button"
            role="radio"
            aria-checked={selected}
            lang={code}
            dir={code === 'ar' ? 'rtl' : 'ltr'}
            onClick={() => setLocale(code)}
            className={cn(
              'min-h-11 min-w-20 rounded-lg px-4 text-sm font-medium transition-colors',
              selected
                ? 'bg-background text-primary-700 shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            {LOCALE_NAME[code]}
          </button>
        );
      })}
    </div>
  );
}
