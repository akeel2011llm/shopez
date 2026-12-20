// ===========================================
// Ready-made extraction rules for Bahrain online supermarkets
// ===========================================
//
// Each preset was run against the live site with the worker's own extractor
// (worker/src/live-check.ts) and read prices, images, links and availability for
// every product on the page. They are a starting point, not a promise: a shop
// that redesigns its pages breaks its rules, and the run log on the admin screen
// is where that shows up.

export interface SourcePreset {
  id: string;
  name: string;
  baseUrl: string;
  description: string;
  refreshHours: number;
  maxPages: number;
  maxProducts: number;
  config: Record<string, unknown>;
}

const ALOSRA_CATEGORIES = [
  'fruits',
  'vegetables',
  'bakery',
  'beverages',
  'fresh-chilled',
  'food-cupboard',
  'frozen-food',
  'meat-seafood',
];

const MEGAMART_CATEGORIES = [
  'fresh_2865',
  'beverages_2890',
  'breakfast-snacking_2886',
  'cooking-ingredients_2872',
  'frozen_2857',
  'household_2882',
];

export const SOURCE_PRESETS: readonly SourcePreset[] = [
  {
    id: 'alosra',
    name: 'Al Osra Online',
    baseUrl: 'https://www.alosraonline.com/',
    description: 'Fruit, vegetables, bakery, drinks, chilled, pantry, frozen, meat and fish.',
    refreshHours: 24,
    maxPages: 8,
    maxProducts: 800,
    config: {
      listingUrls: ALOSRA_CATEGORIES.map((c) => `https://www.alosraonline.com/${c}.html`),
      productSelector: 'form.product-item',
      fields: {
        name: { selector: 'a.product-item-link' },
        price: { selector: 'span.price' },
        link: { selector: 'a.product-item-link', attr: 'href' },
        image: { selector: 'img.product-image-photo', attr: 'src' },
        unit: { selector: '.text-font12' },
        sourceProductId: { attr: 'data-sku' },
        availability: { selector: "button[aria-label^='Add to Cart']" },
      },
      store: 'Al Osra Online',
      region: 'BH',
      defaultUnit: 'piece',
      loadImages: false,
    },
  },
  {
    id: 'megamart',
    name: 'MegaMart',
    baseUrl: 'https://www.megamart.bh/',
    description: 'Fresh food, drinks, snacks, cooking ingredients, frozen and household.',
    refreshHours: 24,
    maxPages: 6,
    maxProducts: 800,
    config: {
      listingUrls: MEGAMART_CATEGORIES.map((c) => `https://www.megamart.bh/en/catalogue/category/${c}/`),
      productSelector: '.productBox',
      waitForSelector: '.productBox',
      fields: {
        name: { selector: '.excerpt span' },
        price: { selector: '.price .cost' },
        link: { selector: 'a', attr: 'href' },
        image: { selector: '.img img', attr: 'src' },
        sourceProductId: { attr: 'data-product-id' },
        availability: { selector: '.addToCart span' },
      },
      store: 'MegaMart',
      region: 'BH',
      defaultUnit: 'piece',
    },
  },
];
