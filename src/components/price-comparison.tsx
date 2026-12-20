import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, TrendingDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatFils } from '@/lib/money';
import type { Offer } from '@/lib/offers';
import type { ComparisonGroup } from '@/lib/offer-matching';

export function compareHref(group: ComparisonGroup<Offer>): string {
  return `/catalogue/compare/${encodeURIComponent(group.key)}`;
}

/** The cheapest offers as "MegaMart" or "MegaMart and Al Osra". */
export function cheapestStoresLabel(group: ComparisonGroup<Offer>): string {
  return group.cheapest.map(o => o.store).join(' and ');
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
  const storeCount = group.stores.length;
  const others = group.stores.filter(s => s !== offer.store);
  const unconfirmed = group.cheapest.some(o => o.freshness !== 'fresh');

  let headline: string;
  let detail: string | null = null;
  let tone: 'best' | 'neutral' = 'neutral';

  if (group.spreadFils === null) {
    headline = `Also at ${others.join(', ')}`;
    detail = 'Not enough readable prices to compare yet';
  } else if (group.spreadFils === 0) {
    headline = `Same price at ${storeCount} stores`;
  } else if (group.cheapest.some(o => o.id === offer.id)) {
    tone = 'best';
    headline = `Cheapest of ${storeCount} stores`;
    detail = `${formatFils(group.spreadFils)} less than ${group.dearest?.store}`;
  } else {
    headline = `Cheaper at ${cheapestStoresLabel(group)}`;
    const low = group.cheapest[0].price_fils;
    detail =
      offer.price_fils !== null && low !== null
        ? `${formatFils(offer.price_fils - low)} less (${formatFils(low)})`
        : `From ${formatFils(low ?? 0)}`;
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
        <p className="text-xs text-muted-foreground leading-snug">Includes a last known price</p>
      )}
    </div>
  );
}

/** A 44px-high link to the compare view. */
export function CompareLink({ group, className }: { group: ComparisonGroup<Offer>; className?: string }) {
  return (
    <Link
      to={compareHref(group)}
      className={cn(
        'inline-flex min-h-11 items-center gap-1 text-xs font-medium text-primary-700 hover:text-primary-800 hover:underline',
        className
      )}
    >
      Compare {group.stores.length} stores
      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
    </Link>
  );
}
