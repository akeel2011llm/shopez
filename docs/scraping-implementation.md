# Scraping Engine - Implementation Guide

## Overview

The scraping engine uses a **hybrid approach**:
- **Playwright** (Free): For most websites with JavaScript rendering
- **Firecrawl** (500 free credits/month): For complex sites like Talabat

## Architecture

```
src/lib/scraper/
├── types.ts                    ← Type definitions
├── base-adapter.ts             ← Abstract base class
├── registry.ts                 ← Adapter registry
├── pipeline.ts                 ← Full scraping pipeline
└── adapters/
    ├── playwright-adapter.ts   ← Free, handles JS sites
    └── firecrawl-adapter.ts    ← For complex sites
```

## How It Works

### 1. Pipeline Flow

```
Source Config → Create Adapter → Initialize
    ↓
Extract Raw Products (with pagination)
    ↓
Normalize (clean names, prices, etc.)
    ↓
Validate (check required fields)
    ↓
Deduplicate (remove duplicates)
    ↓
Upsert to Database
    ↓
Record Results
```

### 2. Adapter Types

#### Playwright Adapter (Free)
- **Best for**: Most e-commerce websites
- **Handles**: JavaScript rendering, dynamic content
- **Cost**: Free (runs on your server)
- **Speed**: Slower but reliable

#### Firecrawl Adapter (500 free credits/month)
- **Best for**: Complex sites (Talabat, heavily protected sites)
- **Handles**: Anti-bot, CAPTCHAs, complex JS
- **Cost**: Free tier (500 credits/month)
- **Speed**: Fast and reliable

## Usage

### Test Scrapers (Development)

1. Go to **Admin Panel** → **Test Scrapers**
2. Click **Test** on any source
3. View extracted products in real-time

### Add New Source

```typescript
const source: SourceConfig = {
  id: 'my-store',
  name: 'My Store',
  baseUrl: 'https://mystore.bh/products',
  adapterType: 'playwright', // or 'firecrawl'
  isEnabled: true,
  scrapeFrequencyHours: 24,
  rateLimitMs: 2000,
  status: 'idle',
  config: {
    // Optional: Custom CSS selectors
    selectors: {
      productCard: '.my-product-card',
      productName: '.my-product-name',
      price: '.my-price',
    },
    // Optional: Pagination pattern
    paginationPattern: 'query', // or 'path'
  },
};
```

### Firecrawl Setup

1. Sign up at [firecrawl.dev](https://firecrawl.dev)
2. Get your free API key (500 credits/month)
3. Add to `.env`:
   ```bash
   FIRECRAWL_API_KEY=fc-your-key-here
   ```
4. Or add directly in source config:
   ```typescript
   config: {
     apiKey: 'fc-your-key-here',
   }
   ```

## Production Deployment (Render Worker)

In production, the scraping engine runs on Render:

```typescript
// workers/scraper/index.ts
import { runScrapingJob } from './pipeline';

// Cron job: Run every 24 hours
async function scheduledScrape() {
  const sources = await getEnabledSources();
  
  for (const source of sources) {
    const result = await runScrapingJob(source);
    await saveJobResult(source.id, result);
  }
}
```

## Custom Selectors

For each website, you can define custom CSS selectors:

```typescript
config: {
  selectors: {
    productCard: '[data-testid="product-card"]',
    productName: 'h3.product-title',
    brand: '.brand-name',
    price: '.current-price',
    originalPrice: '.was-price',
    image: 'img.product-image',
    productLink: 'a.product-link',
    availability: '.stock-status',
  },
}
```

## Rate Limiting

- **Default**: 2000ms between requests
- **Configurable per source**: `rateLimitMs`
- **Respects website limits**: Prevents blocking

## Error Handling

| Error | Action |
|-------|--------|
| Network timeout | Retry 3x with backoff |
| HTTP 429 | Wait and retry |
| HTTP 403/401 | Mark source as error |
| Parse error (single product) | Skip product, continue |
| Parse error (entire page) | Skip page, continue |
| Complete failure | Mark job failed, preserve data |

## Data Validation

Every product is validated:
- ✅ Name required
- ✅ Price must be positive
- ✅ URL required
- ⚠️ Warnings for missing: image, brand, category

## Deduplication

Products are deduplicated by:
- Name + Brand + Price (case-insensitive)
- Source Product ID (per source)

## Price Cleaning

Handles various formats:
- `BHD 1.850` → `1.850`
- `1,850` → `1.850`
- `1.850 KD` → `1.850`
- `د.ب 1.850` → `1.850`

## Testing

### Browser (Development)
- Uses simulated data
- Tests architecture and UI
- No real scraping

### Render Worker (Production)
- Real Playwright/Firecrawl
- Real websites
- Real database updates

## Run Safety Rules

- **Complete vs partial runs.** A run only ages unseen offers (marks them stale) when it covered every listing URL: no page, product or time bound hit, no failed or blocked page, not cancelled. Otherwise the products seen are recorded, nothing is marked stale, and the reason is logged and shown as a `partial` alert.
- **Per-listing limits.** `maxPages` and `maxProducts` apply to each listing URL (category), so one category cannot starve the others. Pagination or load-more is followed within each category.
- **Whole-job timeout.** `product_sources.total_timeout_ms` overrides the deadline; when NULL the worker scales it with the number of listing URLs (migration `008_scrape_health.sql`).
- **Price sanity check.** A price that jumps or drops by an extreme factor against the last good price is held back and reported, never written. The same figure on a second run is accepted as a real change.
- **No bot-wall bypass, SSRF guard.** Unchanged: blocked pages are reported, never worked around.

## Required Secrets (fail loudly)

The worker and the GitHub Actions workflow need `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`.
- Locally the worker exits with an error naming the missing variable.
- In GitHub, add them under Settings, Secrets and variables, Actions. The workflow fails with an `::error::` annotation when either is empty.
- The Vercel app does not need the service-role key. It only needs the public `VITE_SUPABASE_URL` and anon key.
- Apply `supabase/migrations/008_scrape_health.sql` before the next scrape run.

## Monitoring

The admin Sources page shows, per source:
- **Last successful scrape** and a stale badge when it is older than the source's expected interval (a delayed or dropped GitHub cron).
- **Alerts** when a run read 0 products, far fewer than the last complete run, or only part of the source.

View scraping results:
- **Admin Panel** → **Scraper Test Console**
- See: products found, added, updated, errors
- Expand results to view extracted products

## Next Steps

1. **Add real website URLs** to test with actual sites
2. **Deploy to Render** for production scraping
3. **Set up cron jobs** for scheduled scraping
4. **Connect to Supabase** for real database updates
5. **Add more adapters** for specific websites

## Cost Estimation

### Playwright (Free)
- Unlimited scraping
- Requires server resources
- Best for most sites

### Firecrawl (500 free credits/month)
- 500 pages/month free
- ~$20/month for 3,000 pages
- Best for complex sites

**Recommended**: Use Playwright for 80% of sites, Firecrawl for 20% complex sites.

## Support

For issues or questions:
1. Check scraper test console for errors
2. Review logs in browser console
3. Verify website is accessible
4. Check robots.txt for scraping permissions
