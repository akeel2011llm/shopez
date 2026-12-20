// ===========================================
// Matching the same product across stores
// ===========================================
//
// There is no product catalogue yet, so `scraped_offers` rows from different
// stores are not linked. This module links them at read time and stores
// nothing.
//
// The rule is deliberately conservative, because a wrong match tells a shopper
// that two different products have a price gap. Two offers are the same
// product only when ALL of these hold:
//
//  * their names are identical once case, punctuation, Arabic letter variants,
//    word order and the size text are removed, and they have at least two
//    words (a bare "Milk" is too generic to trust);
//  * both state a size or count that can be read unambiguously, and the sizes
//    are equal after converting units (1 kg equals 1000 g), including the pack
//    multiple (6 x 330 ml is not 1980 ml);
//  * the name's size and the `pack_size` field, when both exist, agree.
//
// A group is shown as a comparison only if it spans at least two stores and
// each store contributes exactly one offer. Two offers from one store under
// the same key is ambiguous (a variant the name does not tell apart), so the
// whole group is left unlinked rather than guessed at.
//
// Money stays in integer fils throughout; the spread is a difference of
// integers.

import { normalizeNumerals } from './money';

export interface MatchableOffer {
  id: string;
  name: string;
  pack_size: string | null;
  store: string;
  price_fils: number | null;
  freshness: 'fresh' | 'stale' | 'failed';
}

type Dimension = 'mass' | 'volume' | 'count';

export interface ParsedSize {
  dimension: Dimension;
  /** Size of one unit, in thousandths of g, ml or pieces. */
  unitMilli: number;
  /** Units in the pack: 6 for "6 x 330ml", otherwise 1. */
  multiple: number;
}

// ===========================================
// Text folding
// ===========================================

/** Lower-cases and folds the Arabic spellings that vary between stores. */
function foldText(input: string): string {
  return normalizeNumerals(input)
    .toLowerCase()
    .replace(/[\u064b-\u065f\u0670\u0640]/g, '') // diacritics and tatweel
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/&/g, ' and ');
}

// ===========================================
// Size parsing
// ===========================================

interface UnitSpec {
  dimension: Dimension;
  /** Thousandths of the base unit (g, ml, piece) in one of this unit. */
  milliPerUnit: number;
}

const UNIT_TABLE: Record<string, UnitSpec> = {};
function defineUnits(names: string[], spec: UnitSpec) {
  for (const n of names) UNIT_TABLE[n] = spec;
}
defineUnits(['kg', 'kgs', 'kilo', 'kilos', 'kilogram', 'kilograms', 'كجم', 'كغ', 'كيلو', 'كيلوغرام', 'كيلوجرام'], { dimension: 'mass', milliPerUnit: 1_000_000 });
defineUnits(['g', 'gm', 'gms', 'gr', 'gram', 'grams', 'جم', 'غ', 'غرام', 'جرام'], { dimension: 'mass', milliPerUnit: 1000 });
defineUnits(['l', 'lt', 'ltr', 'ltrs', 'liter', 'liters', 'litre', 'litres', 'لتر'], { dimension: 'volume', milliPerUnit: 1_000_000 });
defineUnits(['ml', 'mls', 'مل', 'ملل'], { dimension: 'volume', milliPerUnit: 1000 });
defineUnits(['cl'], { dimension: 'volume', milliPerUnit: 10_000 });
defineUnits(['pcs', 'pc', 'pieces', 'piece', 'ct', 'count', 'حبه', 'حبات', 'قطعه', 'قطع'], { dimension: 'count', milliPerUnit: 1000 });

const UNIT_ALTERNATION = Object.keys(UNIT_TABLE)
  .sort((a, b) => b.length - a.length)
  .join('|');

// The lookbehind keeps "1,500g" from being read as 500 g: a number glued to a
// separator is not a number this parser will take a size from.
const SIZE_SOURCE =
  `(?<![\\d.,])(?:(\\d+)\\s*[x×*]\\s*)?(\\d+(?:\\.\\d+)?)\\s*(${UNIT_ALTERNATION})(?![a-z\\u0600-\\u06ff])`;

interface SizeScan {
  sizes: ParsedSize[];
  /** The text with every size match replaced by a space. */
  stripped: string;
}

function scanSizes(folded: string): SizeScan {
  const sizes: ParsedSize[] = [];
  const re = new RegExp(SIZE_SOURCE, 'g');
  const stripped = folded.replace(re, (_m, mult: string | undefined, amount: string, unit: string) => {
    const spec = UNIT_TABLE[unit];
    const multiple = mult ? Number(mult) : 1;
    const unitMilli = Math.round(Number(amount) * spec.milliPerUnit);
    if (spec && unitMilli > 0 && Number.isSafeInteger(multiple) && multiple >= 1) {
      sizes.push({ dimension: spec.dimension, unitMilli, multiple });
    }
    return ' ';
  });
  return { sizes, stripped };
}

export function sizeKey(size: ParsedSize): string {
  const total = size.unitMilli * size.multiple;
  return `${size.dimension}-${total}${size.multiple > 1 ? `-x${size.multiple}` : ''}`;
}

/** The single size an offer states, or null when absent, repeated or in conflict. */
function resolveSize(fromName: ParsedSize[], fromPack: ParsedSize[]): ParsedSize | null {
  const distinct = (list: ParsedSize[]) => new Set(list.map(sizeKey)).size;
  if (distinct(fromName) > 1 || distinct(fromPack) > 1) return null;
  const a = fromName[0];
  const b = fromPack[0];
  if (a && b && sizeKey(a) !== sizeKey(b)) return null;
  return b ?? a ?? null;
}

function trimNumber(n: number): string {
  return String(Number(n.toFixed(3)));
}

/** A size as shoppers read it: "1 kg", "330 ml", "6 × 330 ml". */
export function formatSize(size: ParsedSize): string {
  const single = (milli: number): string => {
    if (size.dimension === 'count') return `${trimNumber(milli / 1000)} pcs`;
    const base = milli / 1000;
    const [big, small] = size.dimension === 'mass' ? ['kg', 'g'] : ['L', 'ml'];
    return base >= 1000 ? `${trimNumber(base / 1000)} ${big}` : `${trimNumber(base)} ${small}`;
  };
  return size.multiple > 1
    ? `${size.multiple} × ${single(size.unitMilli)}`
    : single(size.unitMilli);
}

// ===========================================
// Match keys
// ===========================================

export interface MatchKey {
  key: string;
  size: ParsedSize;
}

/** The key two offers share when they are the same product, or null if unmatchable. */
export function matchKey(offer: Pick<MatchableOffer, 'name' | 'pack_size'>): MatchKey | null {
  const name = scanSizes(foldText(offer.name));
  const pack = scanSizes(foldText(offer.pack_size ?? ''));
  const size = resolveSize(name.sizes, pack.sizes);
  if (!size) return null;

  const words = name.stripped.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if (words.length < 2) return null;

  return { key: `${[...words].sort().join('-')}~${sizeKey(size)}`, size };
}

// ===========================================
// Grouping
// ===========================================

export interface ComparisonGroup<T extends MatchableOffer = MatchableOffer> {
  key: string;
  /** The name to show: the cheapest offer's, else the first offer's. */
  name: string;
  sizeLabel: string;
  /** One offer per store, cheapest first; offers with no price come last. */
  offers: T[];
  stores: string[];
  /** Every offer at the lowest price. Empty when fewer than two have a price. */
  cheapest: T[];
  dearest: T | null;
  /** Dearest minus cheapest, in fils. Null when fewer than two have a price. */
  spreadFils: number | null;
  /** How much of the dearest price the cheapest saves, rounded. */
  savingPercent: number | null;
}

export interface Comparison<T extends MatchableOffer = MatchableOffer> {
  groups: Map<string, ComparisonGroup<T>>;
  byOfferId: Map<string, ComparisonGroup<T>>;
}

const FRESHNESS_RANK = { fresh: 0, stale: 1, failed: 2 } as const;

function compareOffers(a: MatchableOffer, b: MatchableOffer): number {
  const pa = a.price_fils ?? Infinity;
  const pb = b.price_fils ?? Infinity;
  if (pa !== pb) return pa < pb ? -1 : 1;
  const fa = FRESHNESS_RANK[a.freshness];
  const fb = FRESHNESS_RANK[b.freshness];
  if (fa !== fb) return fa - fb;
  return a.store.localeCompare(b.store);
}

function buildGroup<T extends MatchableOffer>(key: string, size: ParsedSize, offers: T[]): ComparisonGroup<T> {
  const sorted = [...offers].sort(compareOffers);
  const priced = sorted.filter(o => o.price_fils !== null);

  let cheapest: T[] = [];
  let dearest: T | null = null;
  let spreadFils: number | null = null;
  let savingPercent: number | null = null;

  if (priced.length >= 2) {
    const low = priced[0].price_fils as number;
    const high = priced[priced.length - 1].price_fils as number;
    cheapest = priced.filter(o => o.price_fils === low);
    dearest = priced[priced.length - 1];
    spreadFils = high - low;
    savingPercent = high > 0 ? Math.round((spreadFils * 100) / high) : 0;
  }

  return {
    key,
    name: sorted[0].name,
    sizeLabel: formatSize(size),
    offers: sorted,
    stores: sorted.map(o => o.store),
    cheapest,
    dearest,
    spreadFils,
    savingPercent,
  };
}

/** Links offers across stores. See the rules at the top of this file. */
export function buildComparison<T extends MatchableOffer>(offers: readonly T[]): Comparison<T> {
  const buckets = new Map<string, { size: ParsedSize; offers: T[] }>();
  for (const offer of offers) {
    const match = matchKey(offer);
    if (!match) continue;
    const bucket = buckets.get(match.key);
    if (bucket) bucket.offers.push(offer);
    else buckets.set(match.key, { size: match.size, offers: [offer] });
  }

  const groups = new Map<string, ComparisonGroup<T>>();
  const byOfferId = new Map<string, ComparisonGroup<T>>();

  for (const [key, { size, offers: members }] of buckets) {
    const stores = new Set(members.map(o => o.store));
    // One offer per store, and at least two stores. A store appearing twice
    // means the key does not tell its variants apart.
    if (stores.size < 2 || stores.size !== members.length) continue;

    const group = buildGroup(key, size, members);
    groups.set(key, group);
    for (const o of members) byOfferId.set(o.id, group);
  }

  return { groups, byOfferId };
}
