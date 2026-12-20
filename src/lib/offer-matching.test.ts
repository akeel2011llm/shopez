import { describe, expect, it } from 'vitest';
import { buildComparison, formatSize, matchKey, type MatchableOffer } from './offer-matching';

let n = 0;
function offer(over: Partial<MatchableOffer> & Pick<MatchableOffer, 'name' | 'store'>): MatchableOffer {
  n += 1;
  return { id: `o${n}`, pack_size: null, price_fils: 1000, freshness: 'fresh', ...over };
}

describe('matchKey', () => {
  it('ignores case, punctuation and word order', () => {
    const a = matchKey({ name: 'Almarai Full-Fat Milk 1L', pack_size: null });
    const b = matchKey({ name: 'MILK, Full Fat - ALMARAI 1 L', pack_size: null });
    expect(a).not.toBeNull();
    expect(a?.key).toBe(b?.key);
  });

  it('treats 1 kg and 1000 g as the same size', () => {
    const a = matchKey({ name: 'Basmati Rice Tilda', pack_size: '1 kg' });
    const b = matchKey({ name: 'Tilda Basmati Rice 1000g', pack_size: null });
    expect(a?.key).toBe(b?.key);
  });

  it('keeps different sizes apart', () => {
    const a = matchKey({ name: 'Tilda Basmati Rice 1kg', pack_size: null });
    const b = matchKey({ name: 'Tilda Basmati Rice 5kg', pack_size: null });
    expect(a?.key).not.toBe(b?.key);
  });

  it('keeps a multipack apart from a single pack of the same total', () => {
    const multi = matchKey({ name: 'Pepsi Can 6 x 330ml', pack_size: null });
    const single = matchKey({ name: 'Pepsi Can 1980ml', pack_size: null });
    expect(multi?.key).not.toBe(single?.key);
  });

  it('keeps different brands apart', () => {
    const a = matchKey({ name: 'Almarai Fresh Milk 1L', pack_size: null });
    const b = matchKey({ name: 'Nada Fresh Milk 1L', pack_size: null });
    expect(a?.key).not.toBe(b?.key);
  });

  it('refuses an offer with no readable size', () => {
    expect(matchKey({ name: 'Almarai Fresh Milk', pack_size: null })).toBeNull();
    expect(matchKey({ name: 'Bananas', pack_size: 'per kg' })).toBeNull();
  });

  it('refuses a size glued to a separator rather than misreading it', () => {
    expect(matchKey({ name: 'Rice Basmati 1,500g', pack_size: null })).toBeNull();
  });

  it('refuses a name that is too generic', () => {
    expect(matchKey({ name: 'Milk 1L', pack_size: null })).toBeNull();
  });

  it('refuses when the name and pack size disagree', () => {
    expect(matchKey({ name: 'Almarai Fresh Milk 1L', pack_size: '2 L' })).toBeNull();
  });

  it('refuses a name that states two different sizes', () => {
    expect(matchKey({ name: 'Tilda Basmati Rice 1kg 500g free', pack_size: null })).toBeNull();
  });

  it('reads Arabic digits and Arabic units', () => {
    const a = matchKey({ name: 'حليب المراعي كامل الدسم ١ لتر', pack_size: null });
    const b = matchKey({ name: 'المراعي حليب كامل الدسم 1000 مل', pack_size: null });
    expect(a).not.toBeNull();
    expect(a?.key).toBe(b?.key);
  });
});

describe('formatSize', () => {
  it('writes sizes the way shoppers read them', () => {
    expect(formatSize(matchKey({ name: 'Tilda Basmati Rice 1000g', pack_size: null })!.size)).toBe('1 kg');
    expect(formatSize(matchKey({ name: 'Tilda Basmati Rice 500 g', pack_size: null })!.size)).toBe('500 g');
    expect(formatSize(matchKey({ name: 'Pepsi Can 6 x 330ml', pack_size: null })!.size)).toBe('6 × 330 ml');
    expect(formatSize(matchKey({ name: 'Almarai Milk 1.5L', pack_size: null })!.size)).toBe('1.5 L');
  });
});

describe('buildComparison', () => {
  it('links one product across two stores and measures the spread in fils', () => {
    const osra = offer({ name: 'Almarai Fresh Milk 1L', store: 'Al Osra', price_fils: 650 });
    const mega = offer({ name: 'ALMARAI fresh milk 1 L', store: 'MegaMart', price_fils: 590 });
    const { groups, byOfferId } = buildComparison([osra, mega]);

    expect(groups.size).toBe(1);
    const group = byOfferId.get(osra.id)!;
    expect(byOfferId.get(mega.id)).toBe(group);
    expect(group.cheapest.map(o => o.store)).toEqual(['MegaMart']);
    expect(group.dearest?.store).toBe('Al Osra');
    expect(group.spreadFils).toBe(60);
    expect(group.savingPercent).toBe(9);
    expect(group.offers.map(o => o.store)).toEqual(['MegaMart', 'Al Osra']);
  });

  it('never links different sizes, brands or unreadable sizes', () => {
    const { groups } = buildComparison([
      offer({ name: 'Almarai Fresh Milk 1L', store: 'Al Osra' }),
      offer({ name: 'Almarai Fresh Milk 2L', store: 'MegaMart' }),
      offer({ name: 'Nada Fresh Milk 1L', store: 'MegaMart' }),
      offer({ name: 'Almarai Fresh Milk', store: 'Lulu' }),
    ]);
    expect(groups.size).toBe(0);
  });

  it('does not link a product seen at only one store', () => {
    const { groups } = buildComparison([
      offer({ name: 'Almarai Fresh Milk 1L', store: 'Al Osra' }),
    ]);
    expect(groups.size).toBe(0);
  });

  it('leaves a group unlinked when one store lists the key twice', () => {
    const { groups } = buildComparison([
      offer({ name: 'Almarai Fresh Milk 1L', store: 'Al Osra', price_fils: 650 }),
      offer({ name: 'Almarai Fresh Milk 1L', store: 'Al Osra', price_fils: 700 }),
      offer({ name: 'Almarai Fresh Milk 1L', store: 'MegaMart', price_fils: 590 }),
    ]);
    expect(groups.size).toBe(0);
  });

  it('gives no spread when only one store has a readable price', () => {
    const { groups } = buildComparison([
      offer({ name: 'Almarai Fresh Milk 1L', store: 'Al Osra', price_fils: 650 }),
      offer({ name: 'Almarai Fresh Milk 1L', store: 'MegaMart', price_fils: null, freshness: 'failed' }),
    ]);
    const group = [...groups.values()][0];
    expect(group.spreadFils).toBeNull();
    expect(group.cheapest).toEqual([]);
    expect(group.offers.map(o => o.store)).toEqual(['Al Osra', 'MegaMart']);
  });

  it('reports a zero spread and every tied store as cheapest', () => {
    const { groups } = buildComparison([
      offer({ name: 'Almarai Fresh Milk 1L', store: 'Al Osra', price_fils: 600 }),
      offer({ name: 'Almarai Fresh Milk 1L', store: 'MegaMart', price_fils: 600 }),
    ]);
    const group = [...groups.values()][0];
    expect(group.spreadFils).toBe(0);
    expect(group.cheapest).toHaveLength(2);
  });

  it('handles three stores', () => {
    const { groups } = buildComparison([
      offer({ name: 'Almarai Fresh Milk 1L', store: 'Al Osra', price_fils: 650 }),
      offer({ name: 'Almarai Fresh Milk 1L', store: 'MegaMart', price_fils: 590 }),
      offer({ name: 'Almarai Fresh Milk 1L', store: 'Lulu', price_fils: 610 }),
    ]);
    const group = [...groups.values()][0];
    expect(group.stores).toEqual(['MegaMart', 'Lulu', 'Al Osra']);
    expect(group.spreadFils).toBe(60);
  });
});
