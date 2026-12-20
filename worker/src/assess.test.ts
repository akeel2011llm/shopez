import { describe, expect, it } from 'vitest';
import {
  COLLAPSE_MIN_PREVIOUS,
  anomalyReason,
  assessCompleteness,
  assessHealth,
  classifyPriceChange,
  isCollapse,
  isConfirmedAnomaly,
  screenPrices,
  type KnownOffer,
} from './assess.ts';
import {
  HARD_MAX_TOTAL_TIMEOUT_MS,
  scaledTotalTimeoutMs,
  totalPageCeiling,
  totalProductCeiling,
  type ExtractionReport,
  type ListingReport,
} from './extract.ts';

function report(overrides: Partial<ExtractionReport> = {}): ExtractionReport {
  const listings: ListingReport[] = [{ url: 'https://shop.test/a', pages: 1, products: 10, outcome: 'exhausted' }];
  return {
    products: Array.from({ length: 10 }, (_, i) => ({ key: `k${i}` }) as unknown as ExtractionReport['products'][number]),
    listings,
    rejected: [],
    pagesVisited: 1,
    blockedRequests: [],
    hitBound: false,
    ...overrides,
  } as ExtractionReport;
}

describe('assessCompleteness', () => {
  it('is complete only when every listing was read to the end', () => {
    expect(assessCompleteness(report(), { cancelled: false })).toEqual({ complete: true, reasons: [] });
  });

  it('is not complete when cancelled', () => {
    const result = assessCompleteness(report(), { cancelled: true });
    expect(result.complete).toBe(false);
    expect(result.reasons.join()).toMatch(/cancelled/);
  });

  it('is not complete when a bound was hit, and says which', () => {
    const result = assessCompleteness(report({ hitBound: true, stoppedBecause: 'Reached the time bound of 5ms' }), {
      cancelled: false,
    });
    expect(result.complete).toBe(false);
    expect(result.reasons.join()).toMatch(/time bound/);
  });

  it('names the listings that were not read to the end', () => {
    const result = assessCompleteness(
      report({
        listings: [
          { url: 'https://shop.test/a', pages: 1, products: 10, outcome: 'exhausted' },
          { url: 'https://shop.test/b', pages: 3, products: 5, outcome: 'page-bound' },
        ],
      }),
      { cancelled: false }
    );
    expect(result.complete).toBe(false);
    expect(result.reasons.join()).toContain('https://shop.test/b (page-bound)');
    expect(result.reasons.join()).not.toContain('shop.test/a (');
  });

  it('is not complete after a failed page', () => {
    const result = assessCompleteness(
      report({ rejected: [{ reason: 'page-failed', detail: 'Could not load https://shop.test/a' } as ExtractionReport['rejected'][number]] }),
      { cancelled: false }
    );
    expect(result.complete).toBe(false);
  });

  it('is not complete when no products were read', () => {
    expect(assessCompleteness(report({ products: [] }), { cancelled: false }).complete).toBe(false);
  });

  it('is not complete when far fewer products were read than last time', () => {
    const result = assessCompleteness(report(), { cancelled: false, previousProducts: 100 });
    expect(result.complete).toBe(false);
    expect(result.reasons.join()).toMatch(/last good run/);
  });
});

describe('isCollapse', () => {
  it('ignores sources too small for a drop to mean anything', () => {
    expect(isCollapse(0, COLLAPSE_MIN_PREVIOUS - 1)).toBe(false);
  });
  it('ignores a first run', () => {
    expect(isCollapse(0, null)).toBe(false);
    expect(isCollapse(0, undefined)).toBe(false);
  });
  it('flags below half of the last good run, not at half', () => {
    expect(isCollapse(49, 100)).toBe(true);
    expect(isCollapse(50, 100)).toBe(false);
  });
});

describe('assessHealth', () => {
  const ok = { complete: true, reasons: [] };
  it('reports zero products as empty', () => {
    expect(assessHealth({ found: 0, previousProducts: 50, completeness: ok }).kind).toBe('empty');
    expect(assessHealth({ found: 0, completeness: ok }).kind).toBe('empty');
  });
  it('reports a collapse as a drop', () => {
    const health = assessHealth({ found: 10, previousProducts: 100, completeness: ok });
    expect(health.kind).toBe('drop');
    expect(health.message).toMatch(/10 products/);
  });
  it('reports an incomplete but healthy run as partial', () => {
    const health = assessHealth({ found: 90, previousProducts: 100, completeness: { complete: false, reasons: ['a limit'] } });
    expect(health.kind).toBe('partial');
    expect(health.message).toContain('a limit');
  });
  it('reports a normal run as ok with no message', () => {
    expect(assessHealth({ found: 95, previousProducts: 100, completeness: ok })).toEqual({ kind: 'ok', message: '' });
  });
});

describe('classifyPriceChange', () => {
  it('has no opinion without a last good price', () => {
    expect(classifyPriceChange(null, 99999)).toBe('ok');
    expect(classifyPriceChange(undefined, 99999)).toBe('ok');
    expect(classifyPriceChange(0, 99999)).toBe('ok');
  });
  it('flags a 5x jump and a 5x drop, not 4x', () => {
    expect(classifyPriceChange(100, 500)).toBe('jump');
    expect(classifyPriceChange(100, 499)).toBe('ok');
    expect(classifyPriceChange(500, 100)).toBe('drop');
    expect(classifyPriceChange(500, 101)).toBe('ok');
  });
});

describe('screenPrices', () => {
  const row = (key: string, fils: number) => ({ source_key: key, price_fils: fils, raw_price_text: `BHD ${fils / 1000}` });
  const known = (entries: Record<string, KnownOffer>) => new Map(Object.entries(entries));

  it('accepts new offers and ordinary changes', () => {
    const result = screenPrices([row('new', 900), row('old', 650)], known({ old: { priceFils: 600, lastFailureReason: null } }));
    expect(result.accepted).toHaveLength(2);
    expect(result.flagged).toHaveLength(0);
  });

  it('holds back an extreme change and never carries the number into accepted rows', () => {
    const result = screenPrices([row('a', 65000)], known({ a: { priceFils: 650, lastFailureReason: null } }));
    expect(result.accepted).toHaveLength(0);
    expect(result.flagged).toHaveLength(1);
    expect(result.flagged[0].reason).toMatch(/^price-anomaly:65000: jump/);
  });

  it('accepts the same extreme price when it comes twice in a row', () => {
    const reason = anomalyReason('jump', 650, 65000, null);
    expect(isConfirmedAnomaly(reason, 65000)).toBe(true);
    const result = screenPrices([row('a', 65000)], known({ a: { priceFils: 650, lastFailureReason: reason } }));
    expect(result.accepted).toHaveLength(1);
    expect(result.confirmed).toBe(1);
  });

  it('does not confirm a different extreme price', () => {
    const reason = anomalyReason('jump', 650, 65000, null);
    expect(isConfirmedAnomaly(reason, 6500)).toBe(false);
    const result = screenPrices([row('a', 6500)], known({ a: { priceFils: 650, lastFailureReason: reason } }));
    expect(result.flagged).toHaveLength(1);
  });

  it('does not confirm 650 against a held 6500', () => {
    expect(isConfirmedAnomaly(anomalyReason('jump', 50, 6500, null), 650)).toBe(false);
  });
});

describe('scaledTotalTimeoutMs', () => {
  it('grows with the number of listing URLs', () => {
    expect(scaledTotalTimeoutMs(8)).toBeGreaterThan(scaledTotalTimeoutMs(1));
  });
  it('gives eight categories far more than the old fixed 120s', () => {
    expect(scaledTotalTimeoutMs(8)).toBeGreaterThan(8 * 45_000);
  });
  it('uses an explicit per-source value instead of scaling', () => {
    expect(scaledTotalTimeoutMs(8, 90_000)).toBe(90_000);
  });
  it('ignores a nonsensical explicit value', () => {
    expect(scaledTotalTimeoutMs(2, 0)).toBe(scaledTotalTimeoutMs(2));
    expect(scaledTotalTimeoutMs(2, -5)).toBe(scaledTotalTimeoutMs(2));
    expect(scaledTotalTimeoutMs(2, Number.NaN)).toBe(scaledTotalTimeoutMs(2));
    expect(scaledTotalTimeoutMs(2, null)).toBe(scaledTotalTimeoutMs(2));
  });
  it('never exceeds the hard limit', () => {
    expect(scaledTotalTimeoutMs(1_000_000)).toBe(HARD_MAX_TOTAL_TIMEOUT_MS);
    expect(scaledTotalTimeoutMs(1, 10 ** 12)).toBe(HARD_MAX_TOTAL_TIMEOUT_MS);
  });
});

describe('per-listing ceilings', () => {
  it('multiply the per-listing limit by the number of listings', () => {
    expect(totalPageCeiling(8, 10)).toBe(80);
    expect(totalProductCeiling(6, 800)).toBe(4800);
  });
  it('are capped so no configuration can run away', () => {
    expect(totalPageCeiling(1000, 1000)).toBeLessThanOrEqual(500);
    expect(totalProductCeiling(1000, 1000)).toBeLessThanOrEqual(50_000);
  });
});
