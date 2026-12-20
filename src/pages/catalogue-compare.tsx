// ===========================================
// One product, every store that sells it
// ===========================================
//
// The group comes from `buildComparison`, which links offers only when name,
// size and pack multiple all agree. Nothing is stored, so the page is always
// computed from the latest observed offers. A key that no longer links (a
// store dropped the item, or a second variant appeared) shows "not found"
// rather than a guess.

import React, { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, ExternalLink, Package, Plus, TrendingDown } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { ListSkeleton } from '@/components/ui/skeleton';
import { cn, formatRelativeTime } from '@/lib/utils';
import { useAsync } from '@/lib/use-async';
import { formatFils } from '@/lib/money';
import { listOffersForMatching, offerPriceLabel, freshnessLabel, type Offer } from '@/lib/offers';
import { buildComparison } from '@/lib/offer-matching';
import { cheapestStoresLabel } from '@/components/price-comparison';
import { FreshnessBadge, AddToListPanel } from '@/pages/catalogue';

function safeHttpUrl(value: string): string | null {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch {
    return null;
  }
}

export function CatalogueComparePage() {
  const { key = '' } = useParams<{ key: string }>();
  const offers = useAsync(() => listOffersForMatching(), []);
  const [adding, setAdding] = useState<Offer | null>(null);

  const group = useMemo(
    () => buildComparison(offers.data ?? []).groups.get(key) ?? null,
    [offers.data, key]
  );

  const back = (
    <Link
      to="/catalogue"
      className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-primary-700 hover:underline"
    >
      <ArrowLeft className="w-4 h-4" aria-hidden="true" />
      Back to prices
    </Link>
  );

  if (offers.error) {
    return (
      <div className="space-y-4 animate-fade-in">
        {back}
        <Card>
          <CardContent className="p-4 flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-warning shrink-0 mt-0.5" aria-hidden="true" />
            <div className="flex-1">
              <p className="text-sm font-medium">That did not load</p>
              <p className="text-xs text-muted-foreground mt-0.5 break-words">{offers.error}</p>
            </div>
            <Button variant="outline" size="sm" onClick={offers.reload}>Try again</Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (offers.loading && !offers.data) {
    return (
      <div className="space-y-4 animate-fade-in">
        {back}
        <ListSkeleton rows={3} label="Loading comparison" />
      </div>
    );
  }

  if (!group) {
    return (
      <div className="space-y-4 animate-fade-in">
        {back}
        <Card>
          <CardContent className="py-8">
            <EmptyState
              illustration="search"
              title="This comparison is no longer available"
              description="Fewer than two stores currently list this exact product and size, so there is nothing to compare."
              action={
                <Button asChild className="min-h-11">
                  <Link to="/catalogue">Back to prices</Link>
                </Button>
              }
            />
          </CardContent>
        </Card>
      </div>
    );
  }

  const lowest = group.cheapest[0]?.price_fils ?? null;

  return (
    <div className="space-y-4 animate-fade-in">
      {back}

      <div>
        <h1 className="font-display text-xl sm:text-2xl font-semibold text-balance">{group.name}</h1>
        <p className="text-sm text-muted-foreground mt-0.5">
          {group.sizeLabel} • {group.stores.length} stores
        </p>
      </div>

      <Card>
        <CardContent className="p-4">
          {group.spreadFils === null ? (
            <p className="text-sm text-muted-foreground">
              Only one store has a readable price, so there is no gap to show yet.
            </p>
          ) : group.spreadFils === 0 ? (
            <p className="text-sm font-medium">Every store with a price charges {formatFils(group.cheapest[0].price_fils ?? 0)}.</p>
          ) : (
            <div className="flex items-start gap-3">
              <TrendingDown className="w-5 h-5 text-success-700 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="text-sm font-medium">
                  {cheapestStoresLabel(group)} {group.cheapest.length > 1 ? 'are' : 'is'} cheapest
                </p>
                <p className="text-sm text-muted-foreground mt-0.5">
                  {formatFils(group.spreadFils)} less than {group.dearest?.store}
                  {group.savingPercent !== null && group.savingPercent > 0 ? ` (${group.savingPercent}% saving)` : ''}
                </p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <ul className="space-y-2" aria-label="Prices by store">
        {group.offers.map(offer => {
          const isCheapest = group.cheapest.some(o => o.id === offer.id);
          const extra =
            offer.price_fils !== null && lowest !== null && offer.price_fils > lowest
              ? offer.price_fils - lowest
              : null;
          const link = safeHttpUrl(offer.product_url);
          return (
            <li key={offer.id}>
              <Card className={cn(isCheapest && 'border-primary-300')}>
                <CardContent className="p-3 flex items-center gap-3">
                  <div className="w-12 h-12 rounded-lg bg-muted flex items-center justify-center shrink-0 overflow-hidden">
                    {offer.image_url ? (
                      <img src={offer.image_url} alt="" loading="lazy" referrerPolicy="no-referrer" className="w-full h-full object-contain" />
                    ) : <Package className="w-5 h-5 text-muted-foreground/60" aria-hidden="true" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{offer.store}</p>
                    <p className="text-xs text-muted-foreground truncate">
                      {offer.name} • {freshnessLabel(offer)}
                    </p>
                    {link && (
                      <a
                        href={link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-11 items-center gap-1 text-xs text-primary-700 hover:underline"
                      >
                        View at {offer.store}
                        <ExternalLink className="w-3 h-3" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                  <div className="text-right shrink-0">
                    <p className={cn(
                      'font-display tabular-nums text-base',
                      offer.price_fils === null ? 'text-muted-foreground text-sm' : 'font-semibold text-primary-700'
                    )}>
                      {offerPriceLabel(offer)}
                    </p>
                    {isCheapest && group.spreadFils !== null && group.spreadFils > 0 ? (
                      <p className="text-xs font-medium text-success-700">Cheapest</p>
                    ) : extra !== null ? (
                      <p className="text-xs text-muted-foreground tabular-nums">+{formatFils(extra)}</p>
                    ) : null}
                    <FreshnessBadge offer={offer} />
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-11 text-primary-700 hover:bg-primary-50"
                    onClick={() => setAdding(offer)}
                    aria-label={`Add the ${offer.store} offer to a list`}
                  >
                    <Plus className="w-4 h-4 mr-1" aria-hidden="true" />
                    Add
                  </Button>
                </CardContent>
              </Card>
            </li>
          );
        })}
      </ul>

      <p className="text-xs text-muted-foreground">
        Matched by name and size. Prices are as last read from each store
        {group.offers[0].price_confirmed_at ? `, most recently ${formatRelativeTime(group.offers[0].price_confirmed_at)}` : ''}.
      </p>

      {adding && <AddToListPanel offer={adding} onClose={() => setAdding(null)} />}
    </div>
  );
}
