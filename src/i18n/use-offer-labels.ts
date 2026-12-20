import { useI18n } from './i18n-context';
import type { Offer } from '@/lib/offers';

/** Price and freshness wording for an offer, in the active language. */
export function useOfferLabels() {
  const { t, formatFils } = useI18n();

  return {
    priceLabel: (offer: Offer): string =>
      offer.price_fils === null ? t('catalogue.noPrice') : formatFils(offer.price_fils),
    freshnessText: (offer: Offer): string => {
      switch (offer.freshness) {
        case 'fresh':
          return t('catalogue.freshness.fresh');
        case 'stale':
          return t('catalogue.freshness.stale');
        case 'failed':
          return offer.last_failure_reason
            ? t('catalogue.freshness.failedWhy', { reason: offer.last_failure_reason })
            : t('catalogue.freshness.failed');
      }
    },
  };
}
