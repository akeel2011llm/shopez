import { en, type MessageKey } from './messages/en';
import { ar } from './messages/ar';
import { INTL_TAG, type Locale } from './locales';

type Catalogue = Partial<Record<string, string>>;

const catalogues: Record<Locale, Catalogue> = { en, ar };

export type Params = Record<string, string | number>;

/** A key such as `plural.item`, for which `.one` / `.other` entries exist. */
export type PluralKey = MessageKey extends infer K
  ? K extends `${infer Base}.other`
    ? Base
    : never
  : never;

function interpolate(template: string, params?: Params): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in params ? String(params[name]) : match
  );
}

/**
 * Looks a message up in the active language, then in English, then falls back
 * to the key itself so a gap is visible rather than blank.
 */
export function translate(locale: Locale, key: MessageKey, params?: Params): string {
  const template = catalogues[locale][key] ?? en[key] ?? key;
  return interpolate(template, params);
}

/** Picks the CLDR plural category for the language, then fills {count}. */
export function translatePlural(
  locale: Locale,
  base: PluralKey,
  count: number,
  params?: Params
): string {
  const category = new Intl.PluralRules(INTL_TAG[locale]).select(count);
  const catalogue = catalogues[locale];
  const template =
    catalogue[`${base}.${category}`] ??
    catalogue[`${base}.other`] ??
    (en as Catalogue)[`${base}.${category}`] ??
    (en as Catalogue)[`${base}.other`] ??
    base;
  return interpolate(template, { count, ...params });
}
