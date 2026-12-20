// Runs the real extractor against a live site with a config file. No database,
// no credentials: a way to verify a store's extraction rules end to end.
//   npm run live-check -- path/to/config.json
import { readFileSync } from 'node:fs';
import { launchBrowser, newIsolatedContext } from './browser.ts';
import { DEFAULT_BOUNDS, extractFromSource } from './extract.ts';
import { readExtractionConfig } from './run-job.ts';
import { formatFils } from '../../src/lib/money.ts';

const file = process.argv[2];
if (!file) {
  console.error('usage: npm run live-check -- <config.json> [maxProducts]');
  process.exit(2);
}
const raw = JSON.parse(readFileSync(file, 'utf8')) as unknown;
const config = readExtractionConfig(raw);
const maxProducts = Number(process.argv[3] ?? 60);

const browser = await launchBrowser();
try {
  const context = await newIsolatedContext(browser);
  const started = Date.now();
  const report = await extractFromSource(context, {
    sourceId: 'live-check',
    sourceName: 'live-check',
    adapterType: 'playwright',
    config,
    bounds: { ...DEFAULT_BOUNDS, maxProducts, maxPages: 3, rateLimitMs: 1000 },
  });
  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  console.log(
    JSON.stringify(
      {
        seconds,
        products: report.products.length,
        withImage: report.productsWithImage,
        structured: report.structuredProducts,
        pagesVisited: report.pagesVisited,
        hitBound: report.hitBound,
        stoppedBecause: report.stoppedBecause,
        blocked: report.blockedRequests.slice(0, 5),
        rejectedCount: report.rejected.length,
        rejectedSample: report.rejected.slice(0, 5),
      },
      null,
      1
    )
  );
  const availability = new Map<string, number>();
  for (const p of report.products) availability.set(p.availability, (availability.get(p.availability) ?? 0) + 1);
  console.log('availability', Object.fromEntries(availability));
  for (const p of report.products.slice(0, 8)) {
    console.log(
      `${formatFils(p.priceFils).padEnd(10)} ${p.availability.padEnd(12)} ${p.name.slice(0, 50).padEnd(50)} ${p.provenance.unit} | ${p.imageUrl ? 'img' : 'NOIMG'} ${p.provenance.canonicalUrl}`
    );
  }
} finally {
  await browser.close();
}
