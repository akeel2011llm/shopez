// ===========================================
// Real browser extraction, bounded and guarded
// ===========================================
//
// Replaces the simulated adapter. Nothing here invents a product: a page that
// yields no usable rows yields none, and the caller keeps the last known-good
// data and marks the record stale.
//
// Scraped content is DATA. Selectors come from the source's configuration, and
// everything read out of the page is a string that is parsed in Node. The page
// is never asked to evaluate anything the site supplied, and no value from the
// page becomes code.
//
// Every request the page makes is checked, not just the page URL. A storefront
// controls its own subresources, so an image or script URL is as
// attacker-influenced as a redirect.
//
// One honest limitation: inside Chromium the socket cannot be pinned to an
// address the guard approved, the way worker/src/guarded-fetch.ts does, because
// the browser resolves names itself. The checks here are the URL's shape and
// the addresses it resolves to, which leaves a narrow DNS rebinding window on
// the browser path only. Closing it needs network-level egress restrictions in
// the deployment, which is why the release checklist asks for them.
//
// How a listing is read, in order of preference:
//   1. The DOM, through the configured CSS selectors, after the page has
//      finished rendering, scrolling and "load more" (see dynamic.ts).
//   2. Structured data the page carries: JSON-LD, embedded state, and the JSON
//      APIs the page itself called (see structured.ts). Used when the DOM
//      yields nothing, or always when configured.
// Both feed the same validation, so a structured row is held to the same rules
// as a DOM row.

import type { BrowserContext, Page, Response as PlaywrightResponse, Route } from 'playwright';
import { parseBhd, type MoneyFailureReason } from '../../src/lib/money.ts';
import {
  canonicalProductUrl,
  sourceProductKey,
  type ProductProvenance,
} from '../../src/lib/scraper/identity.ts';
import { checkScrapeTarget, type GuardOptions, type TargetCheck } from '../../src/lib/scraper/net-guard.ts';
import { resolveAllAddresses } from './dns.ts';
import { settlePage, sleep, waitUntil, countProducts } from './dynamic.ts';
import { chooseImageUrl, type ImageCandidate } from './images.ts';
import { BOT_WALL_SOURCE, READ_ROWS_SOURCE, STRUCTURED_BLOCKS_SOURCE, callSource } from './page-scripts.ts';
import { rowsFromJsonTexts, type RawRow } from './structured.ts';

// ===========================================
// Configuration, supplied per source
// ===========================================

export interface FieldSpec {
  /** CSS selector relative to the product container. Omit to read the container. */
  selector?: string;
  /** Attribute to read. Omit to read the trimmed text. */
  attr?: string;
}

export interface SourceExtractionConfig {
  /** Absolute listing URLs to start from. */
  listingUrls: string[];
  /** Selector for one product container. */
  productSelector: string;
  fields: {
    name: FieldSpec;
    price: FieldSpec;
    link: FieldSpec;
    /**
     * Optional. With no `image` field at all, the first image found inside the
     * container is used. With one, the configured attribute is tried first and
     * lazy-load attributes (data-src, srcset, ...) are the fallback.
     */
    image?: FieldSpec;
    nameAr?: FieldSpec;
    unit?: FieldSpec;
    packSize?: FieldSpec;
    availability?: FieldSpec;
    sourceProductId?: FieldSpec;
  };
  /**
   * Next-page control. A link with an href is followed as a navigation. An
   * element with no href (a button) is clicked and the listing re-read.
   * Omitted: `a[rel=next]` / `link[rel=next]` on the same site is followed.
   */
  nextPageSelector?: string;
  /** Waited for before reading, for pages that render late. */
  waitForSelector?: string;
  /** 'auto' (default) scrolls until the listing stops growing; 'off' never scrolls. */
  scroll?: 'auto' | 'off';
  /** A "load more" / "show more" button, pressed until the listing stops growing. */
  loadMoreSelector?: string;
  /** Upper bound on presses of `loadMoreSelector`. Default 20, maximum 100. */
  maxLoadMoreClicks?: number;
  /** Overlays to close before reading, e.g. a consent banner or a store picker. */
  dismissSelectors?: string[];
  /**
   * Structured data fallback. 'auto' (default) uses it only when the DOM
   * selectors found nothing; 'always' merges it with the DOM rows; 'off' never.
   */
  structuredData?: 'auto' | 'always' | 'off';
  /**
   * Read a currency-less numeric price in structured data as dinars. Off by
   * default because such numbers are often minor units.
   */
  structuredAssumeBhd?: boolean;
  /** Load images instead of blocking them. Off by default; addresses are read from the DOM. */
  loadImages?: boolean;
  /** Store or branch the prices apply to. */
  store: string;
  /** Region code, e.g. 'BH'. */
  region: string;
  /** Unit used when a product does not state one. */
  defaultUnit: string;
}

export interface ExtractionBounds {
  /** Pages read per listing URL, following pagination. Not shared between listings. */
  maxPages: number;
  /** Products kept per listing URL. Not shared between listings. */
  maxProducts: number;
  /** Per-navigation timeout. */
  pageTimeoutMs: number;
  /** Whole-job deadline across all listings. See `scaledTotalTimeoutMs`. */
  totalTimeoutMs: number;
  /** Pause between navigations, to stay polite to the source. */
  rateLimitMs: number;
  /** Safety ceiling on pages across the whole run. Default: listings x maxPages, capped. */
  maxTotalPages?: number;
  /** Safety ceiling on products across the whole run. Default: listings x maxProducts, capped. */
  maxTotalProducts?: number;
}

export const DEFAULT_BOUNDS: ExtractionBounds = {
  maxPages: 5,
  maxProducts: 500,
  pageTimeoutMs: 20_000,
  totalTimeoutMs: 120_000,
  rateLimitMs: 2000,
};

/** Hard limits no configuration can raise: they protect the runner, not the source. */
export const HARD_MAX_TOTAL_PAGES = 500;
export const HARD_MAX_TOTAL_PRODUCTS = 50_000;
export const HARD_MAX_TOTAL_TIMEOUT_MS = 3_000_000;

const TIMEOUT_BASE_MS = 60_000;
/**
 * One category page spends 40-45s settling and scrolling before it is read,
 * and a category can have several pages, so each listing URL is budgeted for
 * more than one.
 */
const TIMEOUT_PER_LISTING_MS = 120_000;

/**
 * The whole-job deadline for a source with this many listing URLs. A fixed
 * 120s read about three categories and stopped, so the budget grows with the
 * work. An explicit per-source value (product_sources.total_timeout_ms)
 * overrides it, within the hard limit.
 */
export function scaledTotalTimeoutMs(listingCount: number, explicitMs?: number | null): number {
  if (typeof explicitMs === 'number' && Number.isFinite(explicitMs) && explicitMs > 0) {
    return Math.min(Math.floor(explicitMs), HARD_MAX_TOTAL_TIMEOUT_MS);
  }
  const listings = Math.max(1, Math.floor(listingCount));
  return Math.min(TIMEOUT_BASE_MS + listings * TIMEOUT_PER_LISTING_MS, HARD_MAX_TOTAL_TIMEOUT_MS);
}

export function totalPageCeiling(listingCount: number, maxPagesPerListing: number): number {
  return Math.min(Math.max(1, listingCount) * Math.max(1, maxPagesPerListing), HARD_MAX_TOTAL_PAGES);
}

export function totalProductCeiling(listingCount: number, maxProductsPerListing: number): number {
  return Math.min(Math.max(1, listingCount) * Math.max(1, maxProductsPerListing), HARD_MAX_TOTAL_PRODUCTS);
}

export interface ExtractionContext {
  sourceId: string;
  sourceName: string;
  adapterType: string;
  config: SourceExtractionConfig;
  bounds: ExtractionBounds;
  /** Replaced in tests. Production uses the real net-guard. */
  guard?: { checkTarget: (url: string) => Promise<TargetCheck> };
  guardOptions?: GuardOptions;
  /** Returns false to abort mid-run, used for cancellation. */
  shouldContinue?: () => boolean | Promise<boolean>;
}

// ===========================================
// Results
// ===========================================

export interface ExtractedProduct {
  /** Stable identity within the source. */
  key: string;
  name: string;
  nameAr: string | null;
  /** Exact integer fils. */
  priceFils: number;
  imageUrl: string | null;
  availability: 'in_stock' | 'out_of_stock' | 'unknown';
  provenance: ProductProvenance;
}

export interface RejectedRow {
  reason: 'no-name' | 'no-link' | 'bad-link' | 'bad-price' | 'duplicate' | 'page-failed';
  detail: string;
  /** The raw price text, when the price was the problem. */
  rawPrice?: string;
  /**
   * The offer's identity, when the row got far enough to have one. A price
   * failure carries it so the stored offer can be marked failed and keep its
   * last good price; a row with no usable link has no identity to carry.
   */
  sourceKey?: string;
}

/** How reading one listing URL ended. Only 'exhausted' means it was read to the end. */
export type ListingOutcome =
  | 'exhausted'
  | 'page-bound'
  | 'product-bound'
  | 'time-bound'
  | 'cancelled'
  | 'failed';

export interface ListingReport {
  url: string;
  pages: number;
  products: number;
  outcome: ListingOutcome;
}

export interface ExtractionReport {
  products: ExtractedProduct[];
  /** One entry per listing URL, so a partial run names the categories it missed. */
  listings: ListingReport[];
  rejected: RejectedRow[];
  pagesVisited: number;
  /** Subresource and navigation URLs the guard refused. */
  blockedRequests: string[];
  /** True when a bound stopped the run before the source ran out of pages. */
  hitBound: boolean;
  /** Set when the run stopped early for a reason worth recording. */
  stoppedBecause?: string;
  /** How many of `products` came from structured data rather than the DOM. */
  structuredProducts?: number;
  /** How many products have an image address. */
  productsWithImage?: number;
}

// Resource types never needed for extraction. Skipping them saves most of the
// bytes and most of the time, and the image URL is still read from the DOM.
const SKIPPED_RESOURCE_TYPES = new Set(['image', 'media', 'font']);

export function defaultGuard(options: GuardOptions = {}) {
  return { checkTarget: (url: string) => checkScrapeTarget(url, resolveAllAddresses, options) };
}

export interface RequestGuardOptions {
  /** Let image requests through (still guarded). Fonts and media stay blocked. */
  loadImages?: boolean;
}

/**
 * Installs request filtering on a context. Every request the page makes is
 * either skipped as an unneeded resource type or checked by the guard, and
 * anything refused is aborted with the URL recorded.
 */
export async function installRequestGuard(
  context: BrowserContext,
  guard: { checkTarget: (url: string) => Promise<TargetCheck> },
  blocked: string[],
  options: RequestGuardOptions = {}
): Promise<void> {
  await context.route('**/*', async (route: Route) => {
    const request = route.request();
    const url = request.url();
    const type = request.resourceType();

    if (SKIPPED_RESOURCE_TYPES.has(type) && !(options.loadImages && type === 'image')) {
      await route.abort('blockedbyclient');
      return;
    }

    // data: and about: carry no network traffic and cannot reach a host.
    if (url.startsWith('data:') || url.startsWith('about:') || url.startsWith('blob:')) {
      await route.continue();
      return;
    }

    try {
      const checked = await guard.checkTarget(url);
      if (!checked.ok) {
        blocked.push(url);
        await route.abort('blockedbyclient');
        return;
      }
    } catch {
      blocked.push(url);
      await route.abort('blockedbyclient');
      return;
    }

    await route.continue();
  });
}

// ===========================================
// Reading the page
// ===========================================

const CANDIDATE_KINDS = new Set<ImageCandidate['kind']>(['src', 'srcset', 'style', 'html']);

function asString(v: unknown): string | null {
  return typeof v === 'string' && v.trim() !== '' ? v.slice(0, 4000) : null;
}

/** Page code is untrusted, so what it returns is checked rather than cast. */
function sanitizeRow(raw: unknown): RawRow {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const candidates: ImageCandidate[] = [];
  if (Array.isArray(r.imageCandidates)) {
    for (const c of r.imageCandidates.slice(0, 24)) {
      if (typeof c !== 'object' || c === null) continue;
      const { kind, value } = c as Record<string, unknown>;
      if (typeof value === 'string' && CANDIDATE_KINDS.has(kind as ImageCandidate['kind'])) {
        candidates.push({ kind: kind as ImageCandidate['kind'], value: value.slice(0, 4000) });
      }
    }
  }
  return {
    name: asString(r.name),
    nameAr: asString(r.nameAr),
    price: asString(r.price),
    link: asString(r.link),
    imageCandidates: candidates,
    unit: asString(r.unit),
    packSize: asString(r.packSize),
    availability: asString(r.availability),
    sourceProductId: asString(r.sourceProductId),
  };
}

/** Reads the configured fields out of every product container on the page. */
async function readRows(page: Page, config: SourceExtractionConfig): Promise<RawRow[]> {
  const result: unknown = await page.evaluate(
    callSource(READ_ROWS_SOURCE, {
      productSelector: config.productSelector,
      fields: config.fields,
    })
  );
  if (!Array.isArray(result)) return [];
  return result.slice(0, 5000).map(sanitizeRow);
}

async function readStructuredRows(
  page: Page,
  captured: readonly string[],
  config: SourceExtractionConfig
): Promise<RawRow[]> {
  const blocks: unknown = await page.evaluate(callSource(STRUCTURED_BLOCKS_SOURCE)).catch(() => []);
  const texts = Array.isArray(blocks) ? blocks.filter((t): t is string => typeof t === 'string') : [];
  return rowsFromJsonTexts([...texts, ...captured], { assumeBhd: config.structuredAssumeBhd === true });
}

async function looksLikeBotWall(page: Page): Promise<boolean> {
  const result: unknown = await page.evaluate(callSource(BOT_WALL_SOURCE)).catch(() => false);
  return result === true;
}

export function mapAvailability(raw: string | null): ExtractedProduct['availability'] {
  if (!raw) return 'unknown';
  const text = raw.toLowerCase();
  if (/out of stock|unavailable|sold out|غير متوفر|نفذ/.test(text)) return 'out_of_stock';
  if (/in stock|available|متوفر/.test(text)) return 'in_stock';
  // A purchasable card shows a cart button. Only the whole label counts, so
  // "Add a note" or "Address" in free text is never read as stock.
  if (/^\s*(add( to (cart|basket|bag|trolley))?|buy( now)?|اضف للسلة|أضف إلى السلة)\s*$/.test(text)) return 'in_stock';
  return 'unknown';
}

/** Turns one raw row into a product, or explains why it cannot be one. */
function buildProduct(
  row: RawRow,
  pageUrl: string,
  context: ExtractionContext,
  extractedAt: string
): { product: ExtractedProduct } | { rejected: RejectedRow } {
  const { config, sourceId, sourceName, adapterType } = context;

  if (!row.name) {
    return { rejected: { reason: 'no-name', detail: 'Product container had no name' } };
  }
  if (!row.link) {
    return { rejected: { reason: 'no-link', detail: `No product link for "${row.name}"` } };
  }

  // A relative href must be resolved against the page it came from.
  let absolute: string;
  try {
    absolute = new URL(row.link, pageUrl).toString();
  } catch {
    return { rejected: { reason: 'bad-link', detail: `Unusable link for "${row.name}": ${row.link}` } };
  }

  const canonical = canonicalProductUrl(absolute);
  if (!canonical.ok) {
    return { rejected: { reason: 'bad-link', detail: `Link refused for "${row.name}": ${canonical.reason}` } };
  }

  // Identity before price, so an unreadable price can still be attributed to
  // the offer it belongs to.
  const key = sourceProductKey({ sourceId, sourceProductId: row.sourceProductId, canonicalUrl: canonical.url });

  const price = parseBhd(row.price);
  if (!price.ok) {
    // Never guess. A rejected price leaves the stored price untouched.
    return {
      rejected: {
        reason: 'bad-price',
        detail: `Unreadable price for "${row.name}": ${price.reason satisfies MoneyFailureReason}`,
        rawPrice: row.price ?? '',
        sourceKey: key,
      },
    };
  }

  const imageUrl = chooseImageUrl(row.imageCandidates, pageUrl);

  const provenance: ProductProvenance = {
    sourceId,
    sourceName,
    adapterType,
    canonicalUrl: canonical.url,
    rawPriceText: row.price ?? null,
    extractedAt,
    store: config.store,
    region: config.region,
    currency: 'BHD',
    unit: row.unit ?? config.defaultUnit,
    packSize: row.packSize ?? '',
    variantKey: new URL(canonical.url).search.replace(/^\?/, ''),
    freshness: 'fresh',
  };

  return {
    product: {
      key,
      name: row.name,
      nameAr: row.nameAr,
      priceFils: price.value.fils,
      imageUrl,
      availability: mapAvailability(row.availability),
      provenance,
    },
  };
}

// ===========================================
// Navigation
// ===========================================

const RETRYABLE_STATUS = new Set([429, 502, 503, 504]);
const MAX_NAVIGATION_ATTEMPTS = 3;
const MAX_CAPTURED_BODIES = 20;
const MAX_CAPTURED_BYTES = 5_000_000;

interface NavigationResult {
  response: PlaywrightResponse | null;
  error?: Error;
}

/**
 * Navigates, retrying the failures that are usually transient: a timeout, a
 * dropped connection, or a 429/502/503/504. A request the guard refused is
 * never retried, and nothing retries past the whole-job deadline.
 */
async function navigate(page: Page, target: string, deadline: number): Promise<NavigationResult> {
  let response: PlaywrightResponse | null = null;
  let lastError: Error | undefined;

  for (let attempt = 1; attempt <= MAX_NAVIGATION_ATTEMPTS; attempt++) {
    try {
      response = await page.goto(target, { waitUntil: 'domcontentloaded' });
      lastError = undefined;
      const status = response?.status();
      if (status !== undefined && RETRYABLE_STATUS.has(status) && attempt < MAX_NAVIGATION_ATTEMPTS) {
        const retryAfter = Number(response?.headers()['retry-after']);
        const wait = Number.isFinite(retryAfter) && retryAfter > 0 ? Math.min(retryAfter, 10) * 1000 : attempt * 1000;
        if (Date.now() + wait >= deadline) return { response };
        await sleep(wait);
        continue;
      }
      return { response };
    } catch (error) {
      lastError = error as Error;
      const refused = /ERR_BLOCKED_BY_CLIENT|blockedbyclient/i.test(lastError.message);
      const wait = attempt * 1000;
      if (refused || attempt === MAX_NAVIGATION_ATTEMPTS || Date.now() + wait >= deadline) {
        return { response: null, error: lastError };
      }
      await sleep(wait);
    }
  }
  return { response, error: lastError };
}

/** The href of the next page, when there is one that is safe to follow. */
async function findNextHref(page: Page, config: SourceExtractionConfig, pageUrl: string): Promise<string | null> {
  const configured = config.nextPageSelector;
  const selector = configured ?? 'a[rel~="next"], link[rel="next"]';
  const href = await page
    .locator(selector)
    .first()
    .getAttribute('href', { timeout: 1500 })
    .catch(() => null);
  if (!href) return null;
  try {
    const next = new URL(href, pageUrl);
    // A rel=next the administrator did not configure stays on the same site.
    if (!configured && next.origin !== new URL(pageUrl).origin) return null;
    return next.toString();
  } catch {
    return null;
  }
}

async function listingSignature(page: Page, selector: string): Promise<string> {
  const count = await countProducts(page, selector);
  const first = await page
    .locator(selector)
    .first()
    .textContent({ timeout: 1000 })
    .catch(() => '');
  return `${count}|${(first ?? '').slice(0, 200)}`;
}

/** True when a configured button-style next control is present and pressable. */
async function nextButtonUsable(page: Page, config: SourceExtractionConfig): Promise<boolean> {
  const selector = config.nextPageSelector;
  if (!selector) return false;
  const next = page.locator(selector).first();
  if (!(await next.isVisible().catch(() => false))) return false;
  if (!(await next.isEnabled().catch(() => false))) return false;
  return (await next.getAttribute('aria-disabled', { timeout: 1000 }).catch(() => null)) !== 'true';
}

/** Presses a button-style next control and waits for the listing to change. */
async function clickNext(page: Page, config: SourceExtractionConfig): Promise<boolean> {
  const selector = config.nextPageSelector;
  if (!selector || !(await nextButtonUsable(page, config))) return false;
  const next = page.locator(selector).first();

  const before = await listingSignature(page, config.productSelector);
  try {
    await next.scrollIntoViewIfNeeded({ timeout: 2000 });
    await next.click({ timeout: 3000 });
  } catch {
    return false;
  }
  return waitUntil(async () => (await listingSignature(page, config.productSelector)) !== before, 8000, 300);
}

// ===========================================
// The run
// ===========================================

/**
 * Walks a source's listing pages and returns what could be read.
 *
 * Stops at whichever bound comes first: pages, products, or the whole-job
 * deadline. A failure part-way through still returns what was gathered, so a
 * partial run is usable rather than lost.
 */
export async function extractFromSource(
  context: BrowserContext,
  extraction: ExtractionContext
): Promise<ExtractionReport> {
  const { config, bounds } = extraction;
  const guard = extraction.guard ?? defaultGuard(extraction.guardOptions);
  const blockedRequests: string[] = [];

  await installRequestGuard(context, guard, blockedRequests, { loadImages: config.loadImages === true });

  const products: ExtractedProduct[] = [];
  const rejected: RejectedRow[] = [];
  const seenKeys = new Set<string>();
  const deadline = Date.now() + bounds.totalTimeoutMs;
  const structuredMode = config.structuredData ?? 'auto';

  let pagesVisited = 0;
  let hitBound = false;
  let stoppedBecause: string | undefined;
  let structuredProducts = 0;

  const page = await context.newPage();
  page.setDefaultTimeout(bounds.pageTimeoutMs);
  page.setDefaultNavigationTimeout(bounds.pageTimeoutMs);

  // JSON the page fetches for itself. Kept per navigation, bounded in count
  // and size, and parsed only if the DOM read comes up empty (or 'always').
  let captured: string[] = [];
  let capturedBytes = 0;
  let pendingBodies: Promise<void>[] = [];
  const resetCapture = (): void => {
    captured = [];
    capturedBytes = 0;
    pendingBodies = [];
  };
  if (structuredMode !== 'off') {
    page.on('response', (response) => {
      const kind = response.request().resourceType();
      if ((kind !== 'xhr' && kind !== 'fetch') || !response.ok()) return;
      if (!/json/i.test(response.headers()['content-type'] ?? '')) return;
      if (captured.length + pendingBodies.length >= MAX_CAPTURED_BODIES) return;
      pendingBodies.push(
        response
          .text()
          .then((body) => {
            if (capturedBytes + body.length <= MAX_CAPTURED_BYTES) {
              captured.push(body);
              capturedBytes += body.length;
            }
          })
          .catch(() => undefined)
      );
    });
  }

  type StopKind = 'time' | 'pages' | 'products' | 'cancelled';
  const totalPageCap = bounds.maxTotalPages ?? totalPageCeiling(config.listingUrls.length, bounds.maxPages);
  const totalProductCap = bounds.maxTotalProducts ?? totalProductCeiling(config.listingUrls.length, bounds.maxProducts);
  const listingReports: ListingReport[] = [];

  /** Run-wide limits: the clock, the safety ceilings, and cancellation. */
  const mustStop = async (): Promise<StopKind | null> => {
    if (Date.now() >= deadline) {
      hitBound = true;
      stoppedBecause = `Reached the time bound of ${bounds.totalTimeoutMs}ms`;
      return 'time';
    }
    if (pagesVisited >= totalPageCap) {
      hitBound = true;
      stoppedBecause = `Reached the total page ceiling of ${totalPageCap}`;
      return 'pages';
    }
    if (products.length >= totalProductCap) {
      hitBound = true;
      stoppedBecause = `Reached the total product ceiling of ${totalProductCap}`;
      return 'products';
    }
    if (extraction.shouldContinue && !(await extraction.shouldContinue())) {
      stoppedBecause = 'Cancelled';
      return 'cancelled';
    }
    return null;
  };

  const stopOutcome = (kind: StopKind): ListingOutcome =>
    kind === 'time' ? 'time-bound' : kind === 'cancelled' ? 'cancelled' : kind === 'pages' ? 'page-bound' : 'product-bound';

  /** A listing hit its own limit with more still available. */
  const markListingBound = (listing: ListingReport, outcome: 'page-bound' | 'product-bound', limit: number): void => {
    hitBound = true;
    listing.outcome = outcome;
    const what = outcome === 'page-bound' ? 'page' : 'product';
    stoppedBecause ??= `${listing.url} reached its ${what} bound of ${limit}`;
  };

  /** Validates rows and keeps the new, usable ones. Returns how many were kept. */
  const ingest = (
    rows: readonly RawRow[],
    pageUrl: string,
    fromStructured: boolean,
    listing: ListingReport
  ): number => {
    const extractedAt = new Date().toISOString();
    let added = 0;
    for (const row of rows) {
      if (listing.products >= bounds.maxProducts) {
        markListingBound(listing, 'product-bound', bounds.maxProducts);
        break;
      }
      if (products.length >= totalProductCap) {
        hitBound = true;
        listing.outcome = 'product-bound';
        stoppedBecause = `Reached the total product ceiling of ${totalProductCap}`;
        break;
      }
      const built = buildProduct(row, pageUrl, extraction, extractedAt);
      if ('rejected' in built) {
        rejected.push(built.rejected);
        continue;
      }
      if (seenKeys.has(built.product.key)) {
        rejected.push({ reason: 'duplicate', detail: `Already seen ${built.product.key}` });
        continue;
      }
      seenKeys.add(built.product.key);
      products.push(built.product);
      listing.products += 1;
      added += 1;
      if (fromStructured) structuredProducts += 1;
    }
    return added;
  };

  try {
    const visited = new Set<string>();

    for (const listingUrl of config.listingUrls) {
      const halt = await mustStop();
      if (halt) {
        // Listings never started are reported, so a partial run says exactly
        // which categories it did not read.
        for (const unread of config.listingUrls.slice(config.listingUrls.indexOf(listingUrl))) {
          if (!visited.has(unread)) listingReports.push({ url: unread, pages: 0, products: 0, outcome: stopOutcome(halt) });
        }
        break;
      }
      if (visited.has(listingUrl)) continue;

      // Pages and products are counted per listing, so one big category cannot
      // use up the budget the categories after it need.
      const listing: ListingReport = { url: listingUrl, pages: 0, products: 0, outcome: 'exhausted' };
      listingReports.push(listing);

      let target: string | null = listingUrl;
      let halted = false;

      while (target && !halted) {
        const current: string = target;
        target = null;
        visited.add(current);

        if (pagesVisited > 0 && bounds.rateLimitMs > 0) {
          await sleep(bounds.rateLimitMs);
        }

        // A navigation the guard refuses, or one that simply fails, is a failed
        // page. It must not throw out of the run: the products already gathered
        // from earlier pages are real and have to survive.
        resetCapture();
        const { response, error } = await navigate(page, current, deadline);
        pagesVisited += 1;
        listing.pages += 1;

        if (error) {
          rejected.push({
            reason: 'page-failed',
            detail: `Navigation to ${current} failed: ${error.message}`,
          });
          listing.outcome = 'failed';
          break;
        }
        if (!response) {
          rejected.push({ reason: 'bad-link', detail: `No response from ${current}` });
          listing.outcome = 'failed';
          break;
        }
        if (response.status() >= 400) {
          rejected.push({ reason: 'bad-link', detail: `${current} returned ${response.status()}` });
          listing.outcome = 'failed';
          break;
        }

        // One navigation can hold several "pages" when the next control is a
        // button that swaps the listing in place.
        let anotherPageInPlace = true;
        while (anotherPageInPlace) {
          anotherPageInPlace = false;

          await settlePage(page, config, {
            pageTimeoutMs: bounds.pageTimeoutMs,
            deadline,
            maxProducts: bounds.maxProducts,
          });
          await Promise.allSettled(pendingBodies);

          const pageUrl = page.url();
          const domRows = await readRows(page, config);
          let added = ingest(domRows, pageUrl, false, listing);

          const useStructured = structuredMode === 'always' || (structuredMode === 'auto' && domRows.length === 0);
          if (useStructured && listing.products < bounds.maxProducts) {
            added += ingest(await readStructuredRows(page, captured, config), pageUrl, true, listing);
          }

          if (added === 0 && domRows.length === 0 && (await looksLikeBotWall(page))) {
            // Diagnosis only. The wall is reported and respected, never bypassed.
            // The wording uses the configured address, not text from the page.
            rejected.push({
              reason: 'page-failed',
              detail: `${current} looks like a bot-protection page; it was not bypassed`,
            });
            listing.outcome = 'failed';
          }

          const nextHref = await findNextHref(page, config, pageUrl);
          const hasNextLink = nextHref !== null && !visited.has(nextHref);
          const hasNextButton = !hasNextLink && nextHref === null && added > 0 && (await nextButtonUsable(page, config));
          if (!hasNextLink && !hasNextButton) break;

          // More is available. Stop only for a limit that says so, and say it.
          if (listing.products >= bounds.maxProducts) {
            markListingBound(listing, 'product-bound', bounds.maxProducts);
            break;
          }
          if (listing.pages >= bounds.maxPages) {
            markListingBound(listing, 'page-bound', bounds.maxPages);
            break;
          }
          const halt = await mustStop();
          if (halt) {
            listing.outcome = stopOutcome(halt);
            halted = true;
            break;
          }

          if (hasNextLink) {
            target = nextHref;
          } else {
            resetCapture();
            if (await clickNext(page, config)) {
              pagesVisited += 1;
              listing.pages += 1;
              anotherPageInPlace = true;
            }
          }
        }
      }
    }
  } finally {
    await page.close().catch(() => undefined);
  }

  return {
    products,
    listings: listingReports,
    rejected,
    pagesVisited,
    blockedRequests,
    hitBound,
    stoppedBecause,
    structuredProducts,
    productsWithImage: products.filter((p) => p.imageUrl !== null).length,
  };
}
