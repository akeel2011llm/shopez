import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, TrendingDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useI18n } from '@/i18n/i18n-context';
import type { MessageKey } from '@/i18n/messages/en';
import type { Params } from '@/i18n/translate';
import type { Offer } from '@/lib/offers';
import type { ComparisonGroup } from '@/lib/offer-matching';

type Translate = (key: MessageKey, params?: Params) => string;

export function compareHref(group: ComparisonGroup<Offer>): string {
  return `/catalogue/compare/${encodeURIComponent(group.key)}`;
}

// Store names are usually Latin script. Isolating each one keeps it from
// reordering the Arabic sentence it sits in.
const FIRST_STRONG_ISOLATE = '\u2068';
const POP_DIRECTIONAL_ISOLATE = '\u2069';

/** "MegaMart", "MegaMart and Al Osra", or "A, B and C", in the active language. */
export function storeList(names: string[], t: Translate): string {
  const isolated = names.map(n => `${FIRST_STRONG_ISOLATE}${n}${POP_DIRECTIONAL_ISOLATE}`);
  if (isolated.length <= 1) return isolated[0] ?? '';
  return t('compare.listAnd', {
    rest: isolated.slice(0, -1).join(t('compare.listSeparator')),
    last: isolated[isolated.length - 1],
  });
}

/** The cheapest offers as "MegaMart" or "MegaMart and Al Osra". */
export function cheapestStoresLabel(group: ComparisonGroup<Offer>, t: Translate): string {
  return storeList(group.cheapest.map(o => o.store), t);
}

/**
 * What the comparison says about one offer, in a line or two on a catalogue
 * item. Wording follows the data: a missing price is never a free one, and a
 * cheapest price that was not confirmed by the last run says so.
 */
export function ComparisonSummary({
  group,
  offer,
  className,
}: {
  group: ComparisonGroup<Offer>;
  offer: Offer;
  className?: string;
}) {
  const { t, tp, formatFils } = useI18n();
  const storeCount = group.stores.length;
  const others = group.stores.filter(s => s !== offer.store);
  const unconfirmed = group.cheapest.some(o => o.freshness !== 'fresh');

  let headline: string;
  let detail: string | null = null;
  let tone: 'best' | 'neutral' = 'neutral';

  if (group.spreadFils === null) {
    headline = t('compare.alsoAt', { stores: storeList(others, t) });
    detail = t('compare.notEnoughPrices');
  } else if (group.spreadFils === 0) {
    headline = tp('compare.samePrice', storeCount);
  } else if (group.cheapest.some(o => o.id === offer.id)) {
    tone = 'best';
    headline = tp('compare.cheapestOf', storeCount);
    detail = t('compare.lessThan', {
      amount: formatFils(group.spreadFils),
      store: storeList(group.dearest ? [group.dearest.store] : [], t),
    });
  } else {
    headline = t('compare.cheaperAt', { stores: cheapestStoresLabel(group, t) });
    const low = group.cheapest[0].price_fils;
    detail =
      offer.price_fils !== null && low !== null
        ? t('compare.lessWithLow', { amount: formatFils(offer.price_fils - low), low: formatFils(low) })
        : t('compare.from', { amount: formatFils(low ?? 0) });
  }

  return (
    <div className={cn('space-y-0.5', className)}>
      <p
        className={cn(
          'text-xs font-medium flex items-center gap-1',
          tone === 'best' ? 'text-success-700' : 'text-foreground'
        )}
      >
        {tone === 'best' && <TrendingDown className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
        {headline}
      </p>
      {detail && <p className="text-xs text-muted-foreground leading-snug">{detail}</p>}
      {unconfirmed && group.spreadFils !== null && (
        <p className="text-xs text-muted-foreground leading-snug">{t('compare.includesLastKnown')}</p>
      )}
    </div>
  );
}

/** A 44px-high link to the compare view. */
export function CompareLink({ group, className }: { group: ComparisonGroup<Offer>; className?: string }) {
  const { tp } = useI18n();
  return (
    <Link
      to={compareHref(group)}
      className={cn(
        'inline-flex min-h-11 items-center gap-1 text-xs font-medium text-primary-700 hover:text-primary-800 hover:underline',
        className
      )}
    >
      {tp('compare.link', group.stores.length)}
      <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" aria-hidden="true" />
    </Link>
  );
}
