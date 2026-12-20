// ===========================================
// Judging a run: was it complete, is it healthy, is a price believable
// ===========================================
//
// Pure functions, so every rule here is tested without a browser or a
// database. They share one stance: when in doubt, do LESS. A run that cannot
// prove it read everything does not age the offers it did not see, a run that
// reads far less than last time says so out loud, and a price that jumps by an
// extreme factor is held back and flagged instead of being written.

import { formatFils } from '../../src/lib/money.ts';
import type { ExtractionReport } from './extract.ts';

// ===========================================
// Page problems
// ===========================================

/**
 * True for the rejections that describe a page rather than a product: a
 * navigation that failed, a bot-protection page, a missing response, or an
 * HTTP error status. Their `detail` is wording of ours about a configured
 * address, never text read out of the page.
 */
export function isPageProblem(r: ExtractionReport['rejected'][number]): boolean {
  return (
    r.reason === 'page-failed' ||
    (r.reason === 'bad-link' && /^(No response from \S+|\S+ returned \d{3})$/.test(r.detail))
  );
}

// ===========================================
// Completeness
// ===========================================

/** A run that finds fewer than this share of the last good run is suspect. */
export const COLLAPSE_RATIO = 0.5;
/** Below this many products a source is too small for "far fewer" to mean anything. */
export const COLLAPSE_MIN_PREVIOUS = 8;

export interface Completeness {
  /**
   * True only when the run provably covered everything. Only then may offers
   * the run did not see be marked stale.
   */
  complete: boolean;
  /** Plain-language reasons the run is not complete. Empty when it is. */
  reasons: string[];
}

export function isCollapse(found: number, previous: number | null | undefined): boolean {
  if (typeof previous !== 'number' || previous < COLLAPSE_MIN_PREVIOUS) return false;
  return found < previous * COLLAPSE_RATIO;
}

export function assessCompleteness(
  report: ExtractionReport,
  options: { cancelled: boolean; previousProducts?: number | null }
): Completeness {
  const reasons: string[] = [];

  if (options.cancelled) reasons.push('the run was cancelled');
  if (report.hitBound) reasons.push(report.stoppedBecause ?? 'a limit stopped the run early');

  const unfinished = report.listings.filter((l) => l.outcome !== 'exhausted');
  if (unfinished.length > 0) {
    const shown = unfinished.slice(0, 5).map((l) => `${l.url} (${l.outcome})`);
    const more = unfinished.length > shown.length ? ` and ${unfinished.length - shown.length} more` : '';
    reasons.push(`${unfinished.length} listing${unfinished.length === 1 ? '' : 's'} not read to the end: ${shown.join(', ')}${more}`);
  }

  if (report.rejected.some(isPageProblem)) reasons.push('a page failed, was refused, or looked like a bot wall');
  if (report.products.length === 0) reasons.push('no products were read');
  if (isCollapse(report.products.length, options.previousProducts)) {
    reasons.push(
      `only ${report.products.length} products were read, against ${options.previousProducts} on the last good run`
    );
  }

  return { complete: reasons.length === 0, reasons };
}

// ===========================================
// Health: what an administrator is told
// ===========================================

export type HealthKind = 'ok' | 'partial' | 'empty' | 'drop';

export interface RunHealth {
  kind: HealthKind;
  message: string;
}

/**
 * The state to show an administrator. Selector breakage is silent otherwise:
 * a shop redesign makes a run read zero or a handful of products, and the
 * job still "completes".
 */
export function assessHealth(args: {
  found: number;
  previousProducts?: number | null;
  completeness: Completeness;
}): RunHealth {
  const { found, previousProducts, completeness } = args;
  if (found === 0) {
    return {
      kind: 'empty',
      message:
        'The run read 0 products. The shop may have changed its pages, so check the selectors, or it may be blocking the scraper.',
    };
  }
  if (isCollapse(found, previousProducts)) {
    return {
      kind: 'drop',
      message: `The run read ${found} products, against ${previousProducts} on the last good run. The selectors may no longer match every product.`,
    };
  }
  if (!completeness.complete) {
    return { kind: 'partial', message: `Partial run: ${completeness.reasons.join('; ')}.` };
  }
  return { kind: 'ok', message: '' };
}

// ===========================================
// Price sanity
// ===========================================

/** A price this many times higher, or this many times lower, is held back. */
export const PRICE_ANOMALY_FACTOR = 5;

export type PriceChange = 'ok' | 'jump' | 'drop';

export function classifyPriceChange(lastGoodFils: number | null | undefined, observedFils: number): PriceChange {
  if (typeof lastGoodFils !== 'number' || lastGoodFils <= 0) return 'ok';
  if (observedFils >= lastGoodFils * PRICE_ANOMALY_FACTOR) return 'jump';
  if (observedFils * PRICE_ANOMALY_FACTOR <= lastGoodFils) return 'drop';
  return 'ok';
}

const ANOMALY_PREFIX = 'price-anomaly';

/**
 * The reason stored on a held-back offer. It starts with the held price, so
 * the next run can recognise the same figure arriving twice.
 */
export function anomalyReason(change: 'jump' | 'drop', lastGoodFils: number, observedFils: number, raw: string | null): string {
  const shown = raw ? ` (page said "${raw.slice(0, 60)}")` : '';
  return `${ANOMALY_PREFIX}:${observedFils}: ${change} from ${formatFils(lastGoodFils)} to ${formatFils(observedFils)}${shown}`;
}

/** True when the offer was held back last run for exactly this price. */
export function isConfirmedAnomaly(lastFailureReason: string | null | undefined, observedFils: number): boolean {
  return typeof lastFailureReason === 'string' && lastFailureReason.startsWith(`${ANOMALY_PREFIX}:${observedFils}:`);
}

export interface KnownOffer {
  priceFils: number | null;
  lastFailureReason: string | null;
}

export interface ScreenedRow {
  source_key: string;
  price_fils: number;
  raw_price_text: string | null;
}

export interface ScreenResult<T extends ScreenedRow> {
  accepted: T[];
  /** Rows held back, each with the reason to store on the offer. Never written as prices. */
  flagged: { row: T; reason: string }[];
  /** Rows accepted only because the same extreme price was seen on two runs in a row. */
  confirmed: number;
}

/**
 * Splits observations into those safe to write and those held back.
 *
 * A held-back row keeps the offer's last good price (the database never sees
 * the number). It is written only when the identical price arrives on a
 * second consecutive run, which separates a real repricing from a one-off
 * misread such as a moved decimal point.
 */
export function screenPrices<T extends ScreenedRow>(
  rows: readonly T[],
  known: ReadonlyMap<string, KnownOffer>
): ScreenResult<T> {
  const accepted: T[] = [];
  const flagged: { row: T; reason: string }[] = [];
  let confirmed = 0;

  for (const row of rows) {
    const offer = known.get(row.source_key);
    const change = classifyPriceChange(offer?.priceFils, row.price_fils);
    if (change === 'ok' || !offer || offer.priceFils == null) {
      accepted.push(row);
      continue;
    }
    if (isConfirmedAnomaly(offer.lastFailureReason, row.price_fils)) {
      accepted.push(row);
      confirmed += 1;
      continue;
    }
    flagged.push({ row, reason: anomalyReason(change, offer.priceFils, row.price_fils, row.raw_price_text) });
  }
  return { accepted, flagged, confirmed };
}
